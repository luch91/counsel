import { auditDemand, checkOracleNeutrality, draftDemand, reviewFulfillment, type DemandAudit, type DemandDraft, type FulfillmentReview, type OracleCheck } from "../counsel/index.js";
import type { ReceiptStore } from "../receipts/index.js";
import { AlkahestClient } from "./client.js";

export interface AlkahestCounselOptions {
  goal: string;
  receipts: ReceiptStore;
  alkahest: AlkahestClient;
  buyerAddress?: string;
  sellerAddress?: string;
  knownNeutralOracles?: string[];
}

export class AlkahestCounsel {
  private latest?: DemandDraft;
  constructor(private readonly options: AlkahestCounselOptions) {
    if (!options.goal.trim()) throw new Error("Counsel goal must not be empty.");
  }
  async proposeDemand(): Promise<DemandDraft> { const result = draftDemand({ deliverable: this.options.goal, acceptanceCriteria: [this.options.goal] }); this.latest = result; await this.log("Demand drafted", "succeeded"); return result; }
  async checkOracle(oracle: string): Promise<OracleCheck> { const result = checkOracleNeutrality({ oracle, buyer: this.options.buyerAddress, seller: this.options.sellerAddress, knownNeutralOracles: this.options.knownNeutralOracles }); await this.log(`Oracle check: ${result.status}`, result.safeToProceed ? "succeeded" : "failed"); return result; }
  async reviewDemand(demand: string, oracle?: string): Promise<DemandAudit> { const result = auditDemand({ demand, oracle, buyer: this.options.buyerAddress, seller: this.options.sellerAddress, knownNeutralOracles: this.options.knownNeutralOracles }); await this.log(`Demand audit: ${result.disposition}`, result.disposition === "block" ? "failed" : "succeeded"); return result; }
  async reviewFulfillment(demand: string, fulfillment: string, criteria = this.latest?.checklist ?? []): Promise<FulfillmentReview> { const result = reviewFulfillment({ demand, fulfillment, criteria }); await this.log(`Fulfillment review: ${result.disposition}`, result.disposition === "block" ? "failed" : "succeeded"); return result; }
  encodeArbiter(spec: Parameters<AlkahestClient["encodeArbiter"]>[0]) { return this.options.alkahest.encodeArbiter(spec); }
  create(args: string[]) { return this.options.alkahest.create(args); }
  fulfill(item: string, refUid?: string) { return this.options.alkahest.fulfill(item, refUid); }
  arbitrate(obligation: string, oracleData: string, approved: boolean) { return this.options.alkahest.arbitrate(obligation, oracleData, approved); }
  collect(args: string[]) { return this.options.alkahest.collect(args); }
  reclaim(args: string[]) { return this.options.alkahest.reclaim(args); }
  private log(message: string, phase: "succeeded" | "failed") { return this.options.receipts.append({ action: "counsel-decision", phase, command: { executable: "alkahest", args: ["counsel"], display: "alkahest counsel" }, message }); }
}
