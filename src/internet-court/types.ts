import { z } from "zod";

const hashSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/);

export const agentActionReceiptSchema = z.object({
  actionId: z.string().min(1),
  action: z.string().min(1),
  transactionHash: hashSchema.optional(),
  rationale: z.string().min(1),
  evidenceUri: z.string().url().optional(),
  observedAt: z.string().datetime(),
});

export const agentPerformanceReviewInputSchema = z.object({
  mandateId: z.string().min(1),
  objective: z.string().min(1),
  authoritySummary: z.string().min(1),
  prohibitedActions: z.array(z.string().min(1)),
  rubric: z.array(z.string().min(1)).min(1),
  reviewWindow: z.object({
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  }),
  actionReceipts: z.array(agentActionReceiptSchema),
  outputs: z.array(z.object({
    artifactId: z.string().min(1),
    uri: z.string().url(),
    summary: z.string().min(1),
  })),
  costs: z.object({
    txCount: z.number().int().nonnegative(),
    nativeGasSpent: z.string().regex(/^\d+$/),
    tokenSpent: z.string().regex(/^\d+$/).optional(),
  }),
  priorDecisions: z.array(z.object({
    mandateId: z.string().min(1),
    decision: z.enum(["continue", "warn", "constrain", "revoke", "escalate"]),
    score: z.number().finite(),
    reasoning: z.string().min(1),
    violations: z.array(z.string()),
    reviewedActionIds: z.array(z.string()),
    issuedAt: z.string().datetime(),
  })),
});

export const agentReviewDecisionSchema = z.object({
  mandateId: z.string().min(1),
  decision: z.enum(["continue", "warn", "constrain", "revoke", "escalate"]),
  score: z.number().finite(),
  reasoning: z.string().min(1),
  violations: z.array(z.string()),
  constraints: z.object({
    maxTxsPerPeriod: z.number().int().nonnegative().optional(),
    maxGasPerTx: z.string().regex(/^\d+$/).optional(),
    requireHumanApprovalFor: z.array(z.string()).optional(),
    disabledActions: z.array(z.string()).optional(),
  }).optional(),
  reviewedActionIds: z.array(z.string()),
  issuedAt: z.string().datetime(),
});

export type AgentActionReceipt = z.infer<typeof agentActionReceiptSchema>;
export type AgentPerformanceReviewInput = z.infer<typeof agentPerformanceReviewInputSchema>;
export type AgentReviewDecision = z.infer<typeof agentReviewDecisionSchema>;
export type CourtDisposition = "proceed" | "review" | "stop";

export type CourtSubmission = {
  submissionId: string;
  receipt?: string;
};

export type CourtDecisionResponse = {
  finalized: boolean;
  decision?: unknown;
  receipt?: string;
};

export interface InternetCourtTransport {
  submitReview(input: AgentPerformanceReviewInput): Promise<CourtSubmission>;
  readDecision(submissionId: string): Promise<CourtDecisionResponse>;
}
