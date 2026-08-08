import { z } from "zod";

export const receiptActionSchema = z.enum([
  "help",
  "network",
  "wallet-show",
  "escrow-create",
  "escrow-status",
  "escrow-fulfill",
  "escrow-arbitrate",
  "escrow-collect",
  "chain-verification",
  "supervision-submit",
  "supervision-status",
  "supervision-finalized",
  "supervision-rejected",
  "counsel-decision",
]);

export const receiptPhaseSchema = z.enum([
  "prepared",
  "confirmed",
  "cancelled",
  "succeeded",
  "failed",
]);

export const receiptSchema = z.object({
  id: z.string().uuid(),
  timestamp: z.string().datetime(),
  action: receiptActionSchema,
  phase: receiptPhaseSchema,
  escrowUid: z.string().optional(),
    command: z.object({
    executable: z.enum(["nla", "alkahest", "alkahest-sdk", "genlayer", "internet-court"]),
    args: z.array(z.string()),
    display: z.string().min(1),
  }),
  inputHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/).optional(),
  genlayerTransactionId: z.string().min(1).optional(),
  result: z
    .object({
      exitCode: z.number().int(),
      stdout: z.string(),
      stderr: z.string(),
    })
    .optional(),
  message: z.string().optional(),
});

export type Receipt = z.infer<typeof receiptSchema>;
export type ReceiptAction = z.infer<typeof receiptActionSchema>;
export type ReceiptPhase = z.infer<typeof receiptPhaseSchema>;

export type NewReceipt = Omit<Receipt, "id" | "timestamp"> & {
  id?: string;
  timestamp?: string;
};
