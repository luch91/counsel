import { createSupervisionEnvelope } from "./canonical.js";
import {
  supervisionDecisionSchema,
  supervisionModeSchema,
  type SupervisionAssessment,
  type SupervisionDecisionLike,
  type SupervisionInputLike,
  type SupervisionMode,
} from "./types.js";

export interface AssessSupervisionInput {
  mode: SupervisionMode;
  expectedInput: SupervisionInputLike;
  decision: SupervisionDecisionLike;
}

export function assessSupervisionDecision(input: AssessSupervisionInput): SupervisionAssessment {
  const mode = supervisionModeSchema.parse(input.mode);
  const expected = createSupervisionEnvelope(input.expectedInput);
  const decision = supervisionDecisionSchema.parse(input.decision);

  if (decision.inputHash !== expected.inputHash) {
    throw new Error(
      `GenLayer decision input hash ${decision.inputHash} does not match expected hash ${expected.inputHash}.`,
    );
  }
  if (decision.policyVersion !== expected.input.policyVersion) {
    throw new Error(
      `GenLayer decision policy ${decision.policyVersion} does not match expected policy ${expected.input.policyVersion}.`,
    );
  }

  const base = {
    mode,
    inputHash: expected.inputHash,
    transactionId: decision.transactionId,
    finalityState: decision.finalityState,
    verdict: decision.verdict,
    reason: decision.reason,
    evidenceFindings: [...decision.evidenceFindings],
  };

  if (mode === "observe") {
    return { ...base, readyForArbitration: false };
  }
  if (decision.finalityState !== "finalized") {
    throw new Error(
      `Approval-gated supervision requires a finalized decision. Current state: ${decision.finalityState}.`,
    );
  }
  if (decision.verdict === "undetermined") {
    return { ...base, readyForArbitration: false };
  }

  return {
    ...base,
    readyForArbitration: true,
    arbitrationDecision: decision.verdict === "approve",
  };
}
