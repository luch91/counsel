import { z } from "zod";

const uidSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/).transform((value) => value.toLowerCase() as `0x${string}`);
const hashSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/).transform((value) => value.toLowerCase() as `0x${string}`);

export const supervisionModeSchema = z.enum(["observe", "approval-gated"]);
export const supervisionVerdictSchema = z.enum(["approve", "reject", "undetermined"]);
export const supervisionFinalitySchema = z.enum([
  "pending",
  "accepted",
  "appealed",
  "finalized",
  "undetermined",
  "failed",
]);

export const supervisionInputSchema = z.object({
  chainId: z.number().int().positive().safe(),
  escrowUid: uidSchema,
  fulfillmentUid: uidSchema,
  demand: z.string().trim().min(1),
  fulfillment: z.string().trim().min(1),
  evidenceReferences: z.array(z.string().trim().min(1)),
  policyVersion: z.string().trim().min(1),
});

export const supervisionDecisionSchema = z.object({
  verdict: supervisionVerdictSchema,
  inputHash: hashSchema,
  policyVersion: z.string().trim().min(1),
  reason: z.string().trim().min(1),
  evidenceFindings: z.array(z.string().trim().min(1)),
  transactionId: z.string().trim().min(1),
  finalityState: supervisionFinalitySchema,
});

export type SupervisionMode = z.infer<typeof supervisionModeSchema>;
export type SupervisionVerdict = z.infer<typeof supervisionVerdictSchema>;
export type SupervisionFinality = z.infer<typeof supervisionFinalitySchema>;
export type SupervisionInput = z.infer<typeof supervisionInputSchema>;
export type SupervisionInputLike = z.input<typeof supervisionInputSchema>;
export type SupervisionDecision = z.infer<typeof supervisionDecisionSchema>;
export type SupervisionDecisionLike = z.input<typeof supervisionDecisionSchema>;

export interface SupervisionEnvelope {
  input: SupervisionInput;
  canonicalInput: string;
  inputHash: `0x${string}`;
}

export interface SupervisionAssessment {
  mode: SupervisionMode;
  inputHash: `0x${string}`;
  transactionId: string;
  finalityState: SupervisionFinality;
  verdict: SupervisionVerdict;
  reason: string;
  evidenceFindings: string[];
  readyForArbitration: boolean;
  arbitrationDecision?: boolean;
}
