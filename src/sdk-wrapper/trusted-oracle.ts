import type { AlkahestClient, AttestationWithDemand } from "alkahest-ts";
import { z } from "zod";
import type { Confirmer, ConfirmationCommand } from "../cli-wrapper/confirm.js";
import { confirmStateChange, interactiveConfirmer } from "../cli-wrapper/confirm.js";
import { assertSafeNetwork, type SafeNetwork } from "../cli-wrapper/commands.js";
import type { NewReceipt, ReceiptStore } from "../receipts/index.js";

const uidSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/);

export interface TrustedOracleArbitrationInput {
  fulfillmentUid: `0x${string}`;
  decision: boolean;
  fromBlock?: bigint;
  existingDecisionVerifiedAbsent?: boolean;
}

export interface TrustedOracleArbitrationResult {
  executed: boolean;
  transactionHash?: `0x${string}`;
}

export interface TrustedOracleClientOptions {
  client: AlkahestClient;
  receiptStore: ReceiptStore;
  network: SafeNetwork;
  confirmer?: Confirmer;
}

/**
 * Confirmation-gated manual arbitration for NLA versions whose CLI omits
 * escrow:arbitrate. The SDK listener is used because it safely unwraps the
 * trusted-oracle demand before calling the contract.
 */
export class TrustedOracleClient {
  private readonly client: AlkahestClient;
  private readonly store: ReceiptStore;
  private readonly network: SafeNetwork;
  private readonly confirmer: Confirmer;

  constructor(options: TrustedOracleClientOptions) {
    this.client = options.client;
    this.store = options.receiptStore;
    this.network = assertSafeNetwork(options.network);
    this.confirmer = options.confirmer ?? interactiveConfirmer;
  }

  async arbitrate(input: TrustedOracleArbitrationInput): Promise<TrustedOracleArbitrationResult> {
    const fulfillmentUid = uidSchema.parse(input.fulfillmentUid) as `0x${string}`;
    if (input.fromBlock !== undefined && input.existingDecisionVerifiedAbsent !== true) {
      throw new Error("Bounded public arbitration requires a verified absence of an existing decision.");
    }
    const signer = this.client.address.toLowerCase();
    const command: ConfirmationCommand = {
      executable: "alkahest-sdk",
      args: ["trusted-oracle:arbitrate", "--fulfillment-uid", fulfillmentUid, "--decision", String(input.decision)],
      display: `alkahest-sdk trusted-oracle:arbitrate --fulfillment-uid ${fulfillmentUid} --decision ${input.decision}`,
    };

    await this.append({ action: "escrow-arbitrate", phase: "prepared", command, escrowUid: fulfillmentUid });
    const confirmed = await confirmStateChange(
      {
        command,
        network: this.network,
        consequence: "Record a permanent on-chain arbitration decision and spend gas.",
      },
      this.confirmer,
    );
    if (!confirmed) {
      await this.append({ action: "escrow-arbitrate", phase: "cancelled", command, escrowUid: fulfillmentUid });
      return { executed: false };
    }
    await this.append({ action: "escrow-arbitrate", phase: "confirmed", command, escrowUid: fulfillmentUid });

    try {
      let matched = false;
      const listenerOptions = input.fromBlock === undefined
        ? { mode: "pastUnarbitrated" as const }
        : { mode: "past" as const, fromBlock: input.fromBlock };
      const result = await this.client.arbiters.general.trustedOracle.arbitrateMany(
        async ({ attestation, demand }: AttestationWithDemand) => {
          if (attestation.uid.toLowerCase() !== fulfillmentUid.toLowerCase()) return null;
          const encodedOracle = this.client.arbiters.general.trustedOracle.decodeDemand(demand).oracle;
          if (encodedOracle.toLowerCase() !== signer) {
            throw new Error(`Encoded escrow oracle ${encodedOracle} does not match SDK signer ${this.client.address}.`);
          }
          matched = true;
          return input.decision;
        },
        listenerOptions,
      );
      const decision = result.decisions.find(
        (item) => item.attestation.uid.toLowerCase() === fulfillmentUid.toLowerCase(),
      );
      if (!matched || !decision) {
        throw new Error(`No pending arbitration request was found for fulfillment ${fulfillmentUid}.`);
      }
      const stdout = JSON.stringify({
        fulfillmentUid,
        oracle: this.client.address,
        decision: decision.decision,
        transactionHash: decision.hash,
      });
      await this.append({
        action: "escrow-arbitrate",
        phase: "succeeded",
        command,
        escrowUid: fulfillmentUid,
        result: { exitCode: 0, stdout, stderr: "" },
      });
      return { executed: true, transactionHash: decision.hash };
    } catch (error) {
      await this.append({
        action: "escrow-arbitrate",
        phase: "failed",
        command,
        escrowUid: fulfillmentUid,
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  private append(receipt: NewReceipt): Promise<unknown> {
    return this.store.append(receipt);
  }
}
