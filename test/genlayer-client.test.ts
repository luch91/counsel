import { describe, expect, it, vi } from "vitest";
import {
  CounselGenLayerClient,
  type GenLayerReadClient,
  type GenLayerWriteClient,
} from "../src/genlayer/index.js";

const address = `0x${"1".repeat(40)}` as `0x${string}`;
const escrowUid = `0x${"a".repeat(64)}` as const;
const fulfillmentUid = `0x${"b".repeat(64)}` as const;
const transactionId = `0x${"c".repeat(64)}` as const;

const input = {
  chainId: 11155111,
  escrowUid,
  fulfillmentUid,
  demand: "Provide the report.",
  fulfillment: "The report is available.",
  evidenceReferences: ["https://example.com/report"],
  policyVersion: "counsel-1",
};

function clients(status = "FINALIZED", decision?: string): {
  read: GenLayerReadClient;
  write: GenLayerWriteClient;
} {
  const read = {
    request: vi.fn(async () => ({ status })),
    readContract: vi.fn(async () => decision ?? ""),
  } as unknown as GenLayerReadClient;
  const write = {
    ...read,
    writeContract: vi.fn(async () => transactionId),
  } as unknown as GenLayerWriteClient;
  return { read, write };
}

describe("GenLayer supervision client", () => {
  it("requires confirmation before submitting a write", async () => {
    const { write } = clients();
    const client = new CounselGenLayerClient({
      address,
      readClient: write,
      writeClient: write,
      confirm: async () => false,
    });

    await expect(client.submitEvaluation(input)).rejects.toThrow(/not confirmed/);
    expect(write.writeContract).not.toHaveBeenCalled();
  });

  it("submits the canonical bound arguments after confirmation", async () => {
    const { write } = clients();
    const client = new CounselGenLayerClient({
      address,
      readClient: write,
      writeClient: write,
      confirm: async () => true,
    });

    const result = await client.submitEvaluation(input);
    expect(result.transactionId).toBe(transactionId);
    expect(write.writeContract).toHaveBeenCalledWith(expect.objectContaining({
      functionName: "evaluate",
      args: expect.arrayContaining([expect.stringMatching(/^0x[a-f0-9]{64}$/), 11155111n]),
    }));
  });

  it("maps transaction status without reading state before finality", async () => {
    const { read } = clients("ACCEPTED");
    const client = new CounselGenLayerClient({ address, readClient: read });

    await expect(client.readFinalizedDecision(transactionId, input)).resolves.toMatchObject({
      status: "ACCEPTED",
      finalityState: "accepted",
    });
    expect(read.readContract).not.toHaveBeenCalled();
  });

  it("reads and validates a decision only after finalization", async () => {
    const rawDecision = JSON.stringify({
      verdict: "approve",
      policy_version: "ignored",
      policyVersion: "counsel-1",
      reason: "Evidence supports the demand.",
      evidence_findings: ["The report is present."],
    });
    const { read } = clients("FINALIZED", rawDecision);
    const client = new CounselGenLayerClient({ address, readClient: read });

    const result = await client.readFinalizedDecision(transactionId, input);
    expect(result.decision).toMatchObject({
      verdict: "approve",
      inputHash: expect.stringMatching(/^0x[a-f0-9]{64}$/),
      transactionId,
      finalityState: "finalized",
    });
    expect(read.readContract).toHaveBeenCalledWith(expect.objectContaining({ stateStatus: "finalized" }));
  });
});
