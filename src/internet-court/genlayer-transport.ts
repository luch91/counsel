import type { CounselGenLayerClient } from "../genlayer/index.js";
import type { SupervisionInputLike } from "../supervision/index.js";
import type { AgentPerformanceReviewInput, CourtDecisionResponse, CourtSubmission, InternetCourtTransport } from "./types.js";

export type GenLayerInputMapper = (input: AgentPerformanceReviewInput) => SupervisionInputLike;

/**
 * Adapts the existing GenLayer supervisor to the official Internet Court review shape.
 * The mapper is injected because Internet Court does not define one universal escrow model.
 */
export class GenLayerInternetCourtTransport implements InternetCourtTransport {
  private readonly inputs = new Map<string, SupervisionInputLike>();

  constructor(
    private readonly genlayer: CounselGenLayerClient,
    private readonly mapInput: GenLayerInputMapper,
  ) {}

  async submitReview(input: AgentPerformanceReviewInput): Promise<CourtSubmission> {
    const supervisionInput = this.mapInput(input);
    const submitted = await this.genlayer.submitEvaluation(supervisionInput);
    this.inputs.set(submitted.transactionId, supervisionInput);
    return { submissionId: submitted.transactionId, receipt: submitted.transactionId };
  }

  async readDecision(submissionId: string): Promise<CourtDecisionResponse> {
    const supervisionInput = this.inputs.get(submissionId);
    if (!supervisionInput) throw new Error(`No Internet Court review input is known for ${submissionId}.`);
    const result = await this.genlayer.readFinalizedDecision(submissionId as `0x${string}`, supervisionInput);
    if (result.finalityState !== "finalized" || !result.decision) return { finalized: false, receipt: submissionId };
    const decision = result.decision.verdict === "approve"
      ? "continue"
      : result.decision.verdict === "reject"
        ? "revoke"
        : "escalate";
    return {
      finalized: true,
      receipt: submissionId,
      decision: {
        mandateId: inputMandateId(supervisionInput),
        decision,
        score: decision === "continue" ? 1 : 0,
        reasoning: result.decision.reason,
        violations: result.decision.evidenceFindings,
        reviewedActionIds: [],
        issuedAt: new Date().toISOString(),
      },
    };
  }
}

function inputMandateId(input: SupervisionInputLike): string {
  return `escrow:${input.escrowUid}`;
}
