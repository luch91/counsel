import type { Confirmer } from "../cli-wrapper/confirm.js";
import { confirmStateChange, interactiveConfirmer } from "../cli-wrapper/confirm.js";
import { spawnProcessCommand, type CommandResult } from "../cli-wrapper/runner.js";
import type { ReceiptStore } from "../receipts/index.js";
import { arbitrate, confirm, encodeArbiter, escrowCommand, fulfillEscrow, revoke, stringCreate, type AlkahestCommand, type ArbiterSpec } from "./commands.js";

export interface AlkahestClientOptions {
  receiptStore: ReceiptStore;
  network: "anvil";
  confirmer?: Confirmer;
  runner?: (command: AlkahestCommand) => Promise<CommandResult>;
}

export class AlkahestClient {
  private readonly confirmer: Confirmer;
  private readonly runner: (command: AlkahestCommand) => Promise<CommandResult>;
  constructor(private readonly options: AlkahestClientOptions) {
    if (options.network !== "anvil") throw new Error("Alkahest support is limited to Anvil until public network safety is verified.");
    this.confirmer = options.confirmer ?? interactiveConfirmer;
    this.runner = options.runner ?? ((command) => spawnProcessCommand(command));
  }
  encodeArbiter(spec: ArbiterSpec): AlkahestCommand { return encodeArbiter(spec); }
  async create(args: string[]): Promise<CommandResult | undefined> { return this.mutate(escrowCommand("create", args), "Create an Alkahest escrow."); }
  async fulfill(item: string, refUid?: string): Promise<CommandResult | undefined> { return this.mutate(fulfillEscrow(item, refUid), "Submit an Alkahest fulfillment."); }
  async wait(args: string[]): Promise<CommandResult> { return this.read(escrowCommand("wait", args)); }
  async get(args: string[]): Promise<CommandResult> { return this.read(escrowCommand("get", args)); }
  async reclaim(args: string[]): Promise<CommandResult | undefined> { return this.mutate(escrowCommand("reclaim", args), "Reclaim an expired or rejected escrow."); }
  async collect(args: string[]): Promise<CommandResult | undefined> { return this.mutate(escrowCommand("collect", args), "Collect approved escrow funds."); }
  async createString(value: string, refUid?: string): Promise<CommandResult | undefined> { return this.mutate(stringCreate(value, refUid), "Create an on-chain demand string."); }
  async arbitrate(obligation: string, oracleData: string, approved: boolean): Promise<CommandResult | undefined> { return this.mutate(arbitrate(obligation, oracleData, approved), "Record an arbitration decision."); }
  async confirmArbitration(fulfillment: string, escrow: string, type: "exclusive-revocable" | "exclusive-unrevocable" | "nonexclusive-revocable" | "nonexclusive-unrevocable"): Promise<CommandResult | undefined> { return this.mutate(confirm(fulfillment, escrow, type), "Confirm an arbitration decision."); }
  async revokeArbitration(fulfillment: string, escrow: string, type: "exclusive-revocable" | "nonexclusive-revocable"): Promise<CommandResult | undefined> { return this.mutate(revoke(fulfillment, escrow, type), "Revoke an arbitration decision."); }
  private async read(command: AlkahestCommand): Promise<CommandResult> { const result = await this.runner(command); if (result.exitCode !== 0) throw new Error(result.stderr || result.stdout); return result; }
  private async mutate(command: AlkahestCommand, consequence: string): Promise<CommandResult | undefined> { const ok = await confirmStateChange({ command, network: "anvil", consequence }, this.confirmer); if (!ok) return undefined; return this.read(command); }
}
