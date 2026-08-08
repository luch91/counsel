import {
  auditDemand,
  checkOracleNeutrality,
  draftDemand,
  reviewFulfillment,
  type DemandAudit,
  type DemandDraft,
  type FulfillmentReview,
  type OracleCheck,
} from "../counsel/index.js";
import {
  collectEscrowCommand,
  createEscrowCommand,
  fulfillEscrowCommand,
  type CollectEscrowInput,
  type CreateEscrowInput,
  type FulfillEscrowInput,
  type NlaCommand,
} from "../cli-wrapper/index.js";
import { NlaClient, type MutationResult } from "../cli-wrapper/client.js";
import type {
  TrustedOracleArbitrationInput,
  TrustedOracleArbitrationResult,
  TrustedOracleClient,
} from "../sdk-wrapper/index.js";
import type { ReceiptStore } from "../receipts/index.js";

export interface CounselOptions {
  role: "buyer" | "seller";
  goal: string;
  nla: NlaClient;
  receipts: ReceiptStore;
  oracleClient?: TrustedOracleClient;
  buyerAddress?: string;
  sellerAddress?: string;
  knownNeutralOracles?: string[];
}

export interface CounselActionResult {
  role: CounselOptions["role"];
  action: "escrow-create" | "escrow-fulfill" | "escrow-collect";
  decision: "proceed";
  reason: string;
  command: NlaCommand;
  executed: boolean;
  result: MutationResult;
}

export class Counsel {
  private readonly options: CounselOptions;
  private readonly oracleChecks = new Map<string, OracleCheck>();
  private latestDemand?: DemandDraft;

  constructor(options: CounselOptions) {
    if (!options.goal.trim()) throw new Error("Counsel goal must not be empty.");
    this.options = options;
  }

  async proposeDemand(): Promise<DemandDraft> {
    const result = draftDemand({
      deliverable: this.options.goal,
      acceptanceCriteria: [this.options.goal],
    });
    this.latestDemand = result;
    await this.log(
      "Drafted demand from the principal goal.",
      result.warnings.length === 0 ? "proceed" : "review",
    );
    return result;
  }

  async checkOracle(candidateAddress: string): Promise<OracleCheck> {
    const result = checkOracleNeutrality({
      oracle: candidateAddress,
      buyer: this.options.buyerAddress,
      seller: this.options.sellerAddress,
      knownNeutralOracles: this.options.knownNeutralOracles,
    });
    this.oracleChecks.set(candidateAddress.toLowerCase(), result);
    await this.log(
      `Oracle check: ${result.status}.`,
      result.safeToProceed ? "proceed" : "review",
    );
    return result;
  }

  async reviewDemand(demand: string, criteria: string[] = [], oracle?: string): Promise<DemandAudit> {
    const result = auditDemand({
      demand,
      oracle,
      buyer: this.options.buyerAddress,
      seller: this.options.sellerAddress,
      knownNeutralOracles: this.options.knownNeutralOracles,
    });
    await this.log(
      `Seller demand audit: ${result.disposition}.`,
      result.disposition === "block" ? "stop" : "review",
    );
    return result;
  }

  async prepareEscrowCreation(input: CreateEscrowInput): Promise<CounselActionResult> {
    const oracleCheck = this.oracleChecks.get(input.oracle.toLowerCase());
    if (!oracleCheck?.safeToProceed) {
      await this.log(
        oracleCheck
          ? `Escrow creation refused because oracle check was ${oracleCheck.status}.`
          : "Escrow creation refused because the oracle was not checked.",
        "stop",
      );
      throw new Error("Counsel requires a passing oracle check before escrow creation.");
    }

    const command = createEscrowCommand(input);
    const result = await this.options.nla.create(input);
    return {
      role: this.options.role,
      action: "escrow-create",
      decision: "proceed",
      reason: "Escrow creation passed Counsel checks.",
      command,
      executed: result.executed,
      result,
    };
  }

  async prepareFulfillment(input: FulfillEscrowInput): Promise<CounselActionResult> {
    const review = reviewFulfillment({
      demand: this.latestDemand?.demand ?? this.options.goal,
      fulfillment: input.fulfillment,
      criteria: this.latestDemand?.checklist ?? [],
    });
    if (review.disposition === "block") {
      await this.log(
        "Fulfillment was blocked because it contains manipulation signals.",
        "stop",
        input.escrowUid,
      );
      throw new Error("Counsel blocked the fulfillment before execution.");
    }

    const command = fulfillEscrowCommand(input);
    const result = await this.options.nla.fulfill(input);
    return {
      role: this.options.role,
      action: "escrow-fulfill",
      decision: "proceed",
      reason: "Fulfillment passed Counsel checks.",
      command,
      executed: result.executed,
      result,
    };
  }

  async reviewCounterpartyFulfillment(input: {
    demand: string;
    fulfillment: string;
    criteria?: string[];
  }): Promise<FulfillmentReview> {
    const result = reviewFulfillment({ ...input, criteria: input.criteria ?? [] });
    await this.log(
      `Counterparty fulfillment review: ${result.disposition}.`,
      result.disposition === "block" ? "stop" : "review",
    );
    return result;
  }

  async prepareArbitration(input: TrustedOracleArbitrationInput): Promise<TrustedOracleArbitrationResult> {
    if (!this.options.oracleClient) {
      throw new Error("A trusted oracle client is required for arbitration.");
    }
    return this.options.oracleClient.arbitrate(input);
  }

  async prepareCollection(input: CollectEscrowInput): Promise<CounselActionResult> {
    const command = collectEscrowCommand(input);
    const result = await this.options.nla.collect(input);
    return {
      role: this.options.role,
      action: "escrow-collect",
      decision: "proceed",
      reason: "Collection passed Counsel checks.",
      command,
      executed: result.executed,
      result,
    };
  }

  private async log(
    message: string,
    decision: "proceed" | "review" | "stop",
    escrowUid?: string,
  ): Promise<void> {
    await this.options.receipts.append({
      action: "counsel-decision",
      phase: decision === "stop" ? "failed" : "succeeded",
      escrowUid,
      command: {
        executable: "genlayer",
        args: ["counsel", decision],
        display: `counsel ${decision}`,
      },
      message: `${message} Role: ${this.options.role}.`,
    });
  }
}