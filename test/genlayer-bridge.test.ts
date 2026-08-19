import { describe, expect, it, vi } from "vitest";
import { arbitrateFromGenLayer } from "../src/agent/genlayer-bridge.js";
import { createSupervisionEnvelope } from "../src/supervision/index.js";
import type { ReceiptStore, NewReceipt, Receipt } from "../src/receipts/index.js";

const tx = `0x${"a".repeat(64)}` as `0x${string}`;
const uid = `0x${"b".repeat(64)}` as `0x${string}`;
const input = { chainId: 11155111, escrowUid: `0x${"c".repeat(64)}`, fulfillmentUid: uid, demand: "Deliver the report.", fulfillment: "The report is available.", evidenceReferences: [], policyVersion: "counsel-1" };
const inputHash = createSupervisionEnvelope(input).inputHash;
class Store implements ReceiptStore { rows: Receipt[] = []; async append(value: NewReceipt): Promise<Receipt> { const row = { ...value, id: value.id ?? crypto.randomUUID(), timestamp: value.timestamp ?? new Date().toISOString() } as Receipt; this.rows.push(row); return row; } async list(): Promise<Receipt[]> { return this.rows; } async listByEscrow(): Promise<Receipt[]> { return this.rows; } }
function decision(verdict: "approve" | "reject" | "undetermined") { return { verdict, inputHash, policyVersion: "counsel-1", reason: "reason", evidenceFindings: ["finding"], transactionId: tx, finalityState: "finalized" as const }; }
describe("GenLayer arbitration bridge", () => {
  it.each([["approve", true], ["reject", false]] as const)("maps %s to %s", async (verdict, expected) => { const oracle = { arbitrate: vi.fn(async () => ({ executed: true })) }; const result = await arbitrateFromGenLayer({ transactionId: tx, supervisionInput: input, fulfillmentUid: uid }, { genlayer: { readFinalizedDecision: vi.fn(async () => ({ transactionId: tx, finalityState: "finalized", status: "FINALIZED", decision: decision(verdict) })) } as never, oracle: oracle as never, receipts: new Store() }); expect(result.decision).toBe(expected); expect(oracle.arbitrate).toHaveBeenCalledWith(expect.objectContaining({ decision: expected })); });
  it("hard-stops undetermined", async () => { const oracle = { arbitrate: vi.fn() }; const store = new Store(); await expect(arbitrateFromGenLayer({ transactionId: tx, supervisionInput: input, fulfillmentUid: uid }, { genlayer: { readFinalizedDecision: vi.fn(async () => ({ transactionId: tx, finalityState: "finalized", status: "FINALIZED", decision: decision("undetermined") })) } as never, oracle: oracle as never, receipts: store })).rejects.toThrow(/cannot be mapped/); expect(oracle.arbitrate).not.toHaveBeenCalled(); expect(store.rows).toHaveLength(1); });
  it("rejects forwarding a different fulfillment before reading or arbitrating", async () => {
    const oracle = { arbitrate: vi.fn() };
    const readFinalizedDecision = vi.fn();
    await expect(arbitrateFromGenLayer({ transactionId: tx, supervisionInput: input, fulfillmentUid: `0x${"e".repeat(64)}` }, { genlayer: { readFinalizedDecision } as never, oracle: oracle as never, receipts: new Store() })).rejects.toThrow(/does not match the fulfillment reviewed/);
    expect(readFinalizedDecision).not.toHaveBeenCalled();
    expect(oracle.arbitrate).not.toHaveBeenCalled();
  });
});
