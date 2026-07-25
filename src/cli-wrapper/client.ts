import type { NewReceipt, ReceiptAction, ReceiptStore } from "../receipts/index.js";
import { confirmStateChange, interactiveConfirmer, type Confirmer } from "./confirm.js";
import {
  arbitrateEscrowCommand,
  assertSafeNetwork,
  collectEscrowCommand,
  createEscrowCommand,
  detectCapabilities,
  detectNetwork,
  fulfillEscrowCommand,
  helpCommand,
  networkCommand,
  statusCommand,
  walletShowCommand,
  type ArbitrateEscrowInput,
  type CollectEscrowInput,
  type CreateEscrowInput,
  type FulfillEscrowInput,
  type NlaCommand,
  type NlaCapabilities,
  type StatusOptions,
  type SafeNetwork,
} from "./commands.js";
import { spawnCommand, type CommandResult, type CommandRunner } from "./runner.js";

export interface NlaClientOptions {
  receiptStore: ReceiptStore;
  network: SafeNetwork;
  confirmer?: Confirmer;
  runner?: CommandRunner;
}

export interface MutationResult {
  executed: boolean;
  result?: CommandResult;
}

export class NlaCommandError extends Error {
  constructor(
    readonly command: NlaCommand,
    readonly result: CommandResult,
  ) {
    super(`NLA command failed with exit code ${result.exitCode}: ${command.display}`);
    this.name = "NlaCommandError";
  }
}

export class NlaClient {
  private readonly store: ReceiptStore;
  private readonly expectedNetwork: SafeNetwork;
  private readonly confirmer: Confirmer;
  private readonly runner: CommandRunner;

  constructor(options: NlaClientOptions) {
    this.store = options.receiptStore;
    this.expectedNetwork = assertSafeNetwork(options.network);
    this.confirmer = options.confirmer ?? interactiveConfirmer;
    this.runner = options.runner ?? spawnCommand;
  }

  network(): Promise<CommandResult> {
    return this.read("network", networkCommand());
  }

  async capabilities(): Promise<NlaCapabilities> {
    const result = await this.read("help", helpCommand());
    return detectCapabilities(`${result.stdout}\n${result.stderr}`);
  }

  walletShow(): Promise<CommandResult> {
    return this.read("wallet-show", walletShowCommand());
  }

  status(escrowUid: string, options: StatusOptions = {}): Promise<CommandResult> {
    return this.read("escrow-status", statusCommand(escrowUid, options), escrowUid);
  }

  create(input: CreateEscrowInput): Promise<MutationResult> {
    return this.mutate("escrow-create", createEscrowCommand(input), "Lock tokens in a new escrow.");
  }

  fulfill(input: FulfillEscrowInput): Promise<MutationResult> {
    return this.mutate(
      "escrow-fulfill",
      fulfillEscrowCommand(input),
      "Submit an on-chain commit-reveal fulfillment and spend gas.",
      input.escrowUid,
    );
  }

  async arbitrate(input: ArbitrateEscrowInput): Promise<MutationResult> {
    const capabilities = await this.capabilities();
    if (!capabilities.arbitrate) {
      throw new Error(
        "The installed NLA CLI does not support escrow:arbitrate. Upgrade to a compatible release or use an external oracle service.",
      );
    }
    return this.mutate(
      "escrow-arbitrate",
      arbitrateEscrowCommand(input),
      "Record a permanent on-chain arbitration decision and spend gas.",
      input.escrowUid === "all" ? undefined : input.escrowUid,
    );
  }

  collect(input: CollectEscrowInput): Promise<MutationResult> {
    return this.mutate(
      "escrow-collect",
      collectEscrowCommand(input),
      "Transfer approved escrow funds to the fulfiller and spend gas.",
      input.escrowUid,
    );
  }

  private async verifyNetwork(): Promise<void> {
    const result = await this.network();
    const actual = detectNetwork(`${result.stdout}\n${result.stderr}`);
    if (actual !== this.expectedNetwork) {
      throw new Error(
        actual
          ? `NLA is on ${actual}, but Counsel expected ${this.expectedNetwork}. Switch networks before proceeding.`
          : "Counsel could not verify the active NLA network; refusing the state-changing command.",
      );
    }
  }

  private async read(
    action: ReceiptAction,
    command: NlaCommand,
    escrowUid?: string,
  ): Promise<CommandResult> {
    await this.append({ action, phase: "prepared", command, escrowUid });
    let result: CommandResult;
    try {
      result = await this.runner(command);
    } catch (error) {
      await this.append({
        action,
        phase: "failed",
        command,
        escrowUid,
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
    await this.append({
      action,
      phase: result.exitCode === 0 ? "succeeded" : "failed",
      command,
      escrowUid,
      result,
    });
    if (result.exitCode !== 0) throw new NlaCommandError(command, result);
    return result;
  }

  private async mutate(
    action: ReceiptAction,
    command: NlaCommand,
    consequence: string,
    escrowUid?: string,
  ): Promise<MutationResult> {
    await this.verifyNetwork();
    await this.append({ action, phase: "prepared", command, escrowUid });
    const confirmed = await confirmStateChange(
      { command, network: this.expectedNetwork, consequence },
      this.confirmer,
    );
    if (!confirmed) {
      await this.append({ action, phase: "cancelled", command, escrowUid });
      return { executed: false };
    }
    await this.append({ action, phase: "confirmed", command, escrowUid });
    const result = await this.readAfterConfirmation(action, command, escrowUid);
    return { executed: true, result };
  }

  private async readAfterConfirmation(
    action: ReceiptAction,
    command: NlaCommand,
    escrowUid?: string,
  ): Promise<CommandResult> {
    let result: CommandResult;
    try {
      result = await this.runner(command);
    } catch (error) {
      await this.append({
        action,
        phase: "failed",
        command,
        escrowUid,
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
    await this.append({
      action,
      phase: result.exitCode === 0 ? "succeeded" : "failed",
      command,
      escrowUid,
      result,
    });
    if (result.exitCode !== 0) throw new NlaCommandError(command, result);
    return result;
  }

  private append(receipt: NewReceipt): Promise<unknown> {
    return this.store.append(receipt);
  }
}
