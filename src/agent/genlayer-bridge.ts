import type { TrustedOracleArbitrationResult, TrustedOracleClient } from "../sdk-wrapper/index.js";
import { assessSupervisionDecision } from "../supervision/index.js";
import type { SupervisionInputLike, SupervisionMode } from "../supervision/index.js";
import type { CounselGenLayerClient } from "../genlayer/index.js";
import type { ReceiptStore } from "../receipts/index.js";

export interface GenLayerArbitrationInput { transactionId: `0x${string}`; supervisionInput: SupervisionInputLike; fulfillmentUid: `0x${string}`; mode?: SupervisionMode; fromBlock?: bigint; existingDecisionVerifiedAbsent?: boolean; }
export interface GenLayerArbitrationResult { verdict: "approve" | "reject"; decision: boolean; transactionId: `0x${string}`; arbitration?: TrustedOracleArbitrationResult; }

export async function arbitrateFromGenLayer(input: GenLayerArbitrationInput, dependencies: { genlayer: CounselGenLayerClient; oracle: TrustedOracleClient; receipts: ReceiptStore }): Promise<GenLayerArbitrationResult> {
  if (input.fulfillmentUid.toLowerCase() !== input.supervisionInput.fulfillmentUid.toLowerCase()) {
    throw new Error("Forwarded fulfillment UID does not match the fulfillment reviewed by GenLayer.");
  }
  const result = await dependencies.genlayer.readFinalizedDecision(input.transactionId, input.supervisionInput);
  if (!result.decision) throw new Error("GenLayer did not return a finalized decision.");
  const assessment = assessSupervisionDecision({ mode: input.mode ?? "approval-gated", expectedInput: input.supervisionInput, decision: result.decision });
  if (!assessment.readyForArbitration || assessment.arbitrationDecision === undefined || assessment.verdict === "undetermined") {
    await dependencies.receipts.append({ action: "supervision-rejected", phase: "failed", command: { executable: "genlayer", args: ["supervision:arbitrate", input.transactionId], display: `genlayer supervision:arbitrate ${input.transactionId}` }, inputHash: assessment.inputHash, genlayerTransactionId: input.transactionId, message: `GenLayer verdict ${assessment.verdict} requires human review and was not forwarded.` });
    throw new Error(`GenLayer verdict ${assessment.verdict} cannot be mapped to arbitration.`);
  }
  const arbitration = await dependencies.oracle.arbitrate({ fulfillmentUid: input.fulfillmentUid, decision: assessment.arbitrationDecision, fromBlock: input.fromBlock, existingDecisionVerifiedAbsent: input.existingDecisionVerifiedAbsent });
  return { verdict: assessment.verdict, decision: assessment.arbitrationDecision, transactionId: input.transactionId, arbitration };
}
