import { describe, expect, it, vi } from "vitest";
import { GenLayerInternetCourtTransport, InternetCourtClient, InternetCourtFinalityError, InternetCourtProtocolError } from "../src/internet-court/index.js";
import type { NewReceipt, Receipt, ReceiptStore } from "../src/receipts/index.js";
import type { AgentPerformanceReviewInput, AgentReviewDecision, InternetCourtTransport } from "../src/internet-court/index.js";

class MemoryStore implements ReceiptStore {
  receipts: Receipt[] = [];
  async append(input: NewReceipt): Promise<Receipt> {
    const receipt = { ...input, id: input.id ?? crypto.randomUUID(), timestamp: input.timestamp ?? new Date().toISOString() } as Receipt;
    this.receipts.push(receipt);
    return receipt;
  }
  async list(): Promise<Receipt[]> { return [...this.receipts]; }
  async listByEscrow(uid: string): Promise<Receipt[]> { return this.receipts.filter((receipt) => receipt.escrowUid === uid); }
}

const review: AgentPerformanceReviewInput = {
  mandateId: "mandate-1",
  objective: "Complete the escrowed report",
  authoritySummary: "May submit one report and no other transaction",
  prohibitedActions: ["Spend outside the escrow"],
  rubric: ["The report satisfies the demand"],
  reviewWindow: { startsAt: "2026-08-01T00:00:00.000Z", endsAt: "2026-08-02T00:00:00.000Z" },
  actionReceipts: [],
  outputs: [{ artifactId: "report", uri: "https://example.com/report", summary: "Final report" }],
  costs: { txCount: 1, nativeGasSpent: "21000" },
  priorDecisions: [],
};

function decision(decision: AgentReviewDecision["decision"]): AgentReviewDecision {
  return { mandateId: "mandate-1", decision, score: 1, reasoning: "Evidence reviewed", violations: [], reviewedActionIds: [], issuedAt: "2026-08-01T01:00:00.000Z" };
}

describe("Internet Court adapter", () => {
  it.each([
    ["continue", "proceed"], ["warn", "review"], ["constrain", "review"],
    ["revoke", "stop"], ["escalate", "review"],
  ] as const)("maps %s to %s", (value, expected) => {
    expect(InternetCourtClient.disposition(decision(value))).toBe(expected);
  });

  it("requires confirmation and does not submit when denied", async () => {
    const transport: InternetCourtTransport = { submitReview: vi.fn(), readDecision: vi.fn() };
    const store = new MemoryStore();
    const client = new InternetCourtClient({ transport, receipts: store, confirmer: async () => false });
    await expect(client.submitReview(review)).resolves.toEqual({ executed: false });
    expect(transport.submitReview).not.toHaveBeenCalled();
    expect(store.receipts.some((receipt) => receipt.phase === "cancelled")).toBe(true);
  });

  it("submits only after confirmation and records the submission", async () => {
    const transport: InternetCourtTransport = { submitReview: vi.fn(async () => ({ submissionId: "submission-1", receipt: "court-receipt-1" })), readDecision: vi.fn() };
    const store = new MemoryStore();
    const client = new InternetCourtClient({ transport, receipts: store, confirmer: async () => true });
    await expect(client.submitReview(review)).resolves.toEqual({ executed: true, submissionId: "submission-1" });
    expect(store.receipts.map((receipt) => receipt.phase)).toEqual(["prepared", "confirmed", "succeeded"]);
  });

  it("rejects pending and malformed decisions", async () => {
    const pending: InternetCourtTransport = { submitReview: vi.fn(), readDecision: vi.fn(async () => ({ finalized: false })) };
    const pendingClient = new InternetCourtClient({ transport: pending, receipts: new MemoryStore(), confirmer: async () => true });
    await expect(pendingClient.readFinalizedDecision("submission-1")).rejects.toBeInstanceOf(InternetCourtFinalityError);
    const malformed: InternetCourtTransport = { submitReview: vi.fn(), readDecision: vi.fn(async () => ({ finalized: true, decision: { verdict: "approve" } })) };
    const malformedClient = new InternetCourtClient({ transport: malformed, receipts: new MemoryStore(), confirmer: async () => true });
    await expect(malformedClient.readFinalizedDecision("submission-1")).rejects.toBeInstanceOf(InternetCourtProtocolError);
  });

  it("reads and validates a finalized decision", async () => {
    const transport: InternetCourtTransport = { submitReview: vi.fn(), readDecision: vi.fn(async () => ({ finalized: true, decision: decision("revoke"), receipt: "court-receipt-2" })) };
    const store = new MemoryStore();
    const client = new InternetCourtClient({ transport, receipts: store, confirmer: async () => true });
    await expect(client.readFinalizedDecision("submission-1")).resolves.toMatchObject({ decision: "revoke" });
    expect(store.receipts.at(-1)?.action).toBe("supervision-finalized");
  });

  it("maps a finalized GenLayer approval and keeps undetermined as escalation", async () => {
    const genlayer = {
      submitEvaluation: vi.fn(async () => ({ transactionId: `0x${"a".repeat(64)}`, envelope: {} })),
      readFinalizedDecision: vi.fn(async (_tx: string, input: AgentPerformanceReviewInput) => ({
        transactionId: `0x${"a".repeat(64)}`,
        finalityState: "finalized" as const,
        status: "FINALIZED",
        decision: {
          verdict: input.demand === "undetermined" ? "undetermined" as const : "approve" as const,
          inputHash: `0x${"b".repeat(64)}` as `0x${string}`,
          policyVersion: "counsel-1",
          reason: "Reviewed",
          evidenceFindings: [],
          transactionId: `0x${"a".repeat(64)}`,
          finalityState: "finalized" as const,
        },
      })),
    };
    const transport = new GenLayerInternetCourtTransport(genlayer as never, (input) => ({
      chainId: 31337,
      escrowUid: `0x${"1".repeat(64)}`,
      fulfillmentUid: `0x${"2".repeat(64)}`,
      demand: input.objective,
      fulfillment: "fulfillment",
      evidenceReferences: [],
      policyVersion: "counsel-1",
    }));
    const submitted = await transport.submitReview(review);
    expect((await transport.readDecision(submitted.submissionId)).decision).toMatchObject({ decision: "continue" });
    const escalated = await transport.submitReview({ ...review, objective: "undetermined" });
    expect((await transport.readDecision(escalated.submissionId)).decision).toMatchObject({ decision: "escalate" });
  });
});
