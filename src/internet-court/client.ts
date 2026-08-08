import type { Confirmer } from "../cli-wrapper/confirm.js";
import { confirmStateChange, interactiveConfirmer } from "../cli-wrapper/confirm.js";
import type { ReceiptStore } from "../receipts/index.js";
import {
  agentPerformanceReviewInputSchema,
  agentReviewDecisionSchema,
  type AgentPerformanceReviewInput,
  type AgentReviewDecision,
  type CourtDisposition,
  type InternetCourtTransport,
} from "./types.js";

export class InternetCourtProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InternetCourtProtocolError";
  }
}

export class InternetCourtFinalityError extends Error {
  constructor(readonly submissionId: string) {
    super(`Internet Court decision is not final for submission ${submissionId}.`);
    this.name = "InternetCourtFinalityError";
  }
}

export interface InternetCourtClientOptions {
  transport: InternetCourtTransport;
  receipts: ReceiptStore;
  confirmer?: Confirmer;
  network?: "anvil" | "sepolia" | "base-sepolia";
}

export class InternetCourtClient {
  private readonly transport: InternetCourtTransport;
  private readonly receipts: ReceiptStore;
  private readonly confirmer: Confirmer;
  private readonly network: InternetCourtClientOptions["network"];

  constructor(options: InternetCourtClientOptions) {
    this.transport = options.transport;
    this.receipts = options.receipts;
    this.confirmer = options.confirmer ?? interactiveConfirmer;
    this.network = options.network ?? "anvil";
  }

  async submitReview(input: AgentPerformanceReviewInput): Promise<{ executed: boolean; submissionId?: string }> {
    const validated = agentPerformanceReviewInputSchema.parse(input);
    const command = {
      executable: "internet-court" as const,
      args: ["review", "submit", "--mandate-id", validated.mandateId],
      display: `internet-court review:submit --mandate-id ${validated.mandateId}`,
    };
    await this.receipts.append({ action: "supervision-submit", phase: "prepared", command });
    const confirmed = await confirmStateChange({
      command,
      network: this.network!,
      consequence: "Submit an Internet Court review request and create an external adjudication record.",
    }, this.confirmer);
    if (!confirmed) {
      await this.receipts.append({ action: "supervision-submit", phase: "cancelled", command });
      return { executed: false };
    }
    await this.receipts.append({ action: "supervision-submit", phase: "confirmed", command });
    let submission;
    try {
      submission = await this.transport.submitReview(validated);
    } catch (error) {
      await this.receipts.append({ action: "supervision-submit", phase: "failed", command, message: String(error) });
      throw error;
    }
    if (!submission.submissionId.trim()) throw new InternetCourtProtocolError("Internet Court returned an empty submission id.");
    await this.receipts.append({ action: "supervision-submit", phase: "succeeded", command, genlayerTransactionId: submission.receipt, message: `Submission: ${submission.submissionId}` });
    return { executed: true, submissionId: submission.submissionId };
  }

  async readFinalizedDecision(submissionId: string): Promise<AgentReviewDecision> {
    const response = await this.transport.readDecision(submissionId);
    if (!response.finalized) throw new InternetCourtFinalityError(submissionId);
    const parsed = agentReviewDecisionSchema.safeParse(response.decision);
    if (!parsed.success) throw new InternetCourtProtocolError("Internet Court returned a malformed finalized decision.");
    await this.receipts.append({
      action: "supervision-finalized",
      phase: "succeeded",
      command: { executable: "internet-court", args: ["review", "read", submissionId], display: `internet-court review:read ${submissionId}` },
      genlayerTransactionId: response.receipt,
      message: `Decision: ${parsed.data.decision}`,
    });
    return parsed.data;
  }

  static disposition(decision: AgentReviewDecision): CourtDisposition {
    if (decision.decision === "continue") return "proceed";
    if (decision.decision === "revoke") return "stop";
    return "review";
  }
}
