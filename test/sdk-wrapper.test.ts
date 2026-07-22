import type { AlkahestClient } from "alkahest-ts";
import { describe, expect, it, vi } from "vitest";
import { TrustedOracleClient } from "../src/sdk-wrapper/index.js";
import type { NewReceipt, Receipt, ReceiptStore } from "../src/receipts/index.js";

const fulfillmentUid = `0x${"a".repeat(64)}` as const;
const signer = "0x1111111111111111111111111111111111111111" as const;
const otherOracle = "0x2222222222222222222222222222222222222222" as const;

class MemoryStore implements ReceiptStore {
  receipts: Receipt[] = [];
  async append(input: NewReceipt): Promise<Receipt> {
    const receipt = {
      ...input,
      id: input.id ?? crypto.randomUUID(),
      timestamp: input.timestamp ?? new Date().toISOString(),
    } as Receipt;
    this.receipts.push(receipt);
    return receipt;
  }
  async list(): Promise<Receipt[]> { return [...this.receipts]; }
  async listByEscrow(uid: string): Promise<Receipt[]> {
    return this.receipts.filter((receipt) => receipt.escrowUid === uid);
  }
}

function sdk(encodedOracle = signer): { client: AlkahestClient; arbitrateMany: ReturnType<typeof vi.fn> } {
  const arbitrateMany = vi.fn(async (handler: (request: unknown) => Promise<boolean | null>) => {
    const attestation = { uid: fulfillmentUid };
    const decision = await handler({ attestation, demand: "0x1234" });
    return {
      decisions: decision === null ? [] : [{ hash: `0x${"b".repeat(64)}`, attestation, decision }],
      unwatch: () => {},
    };
  });
  const client = {
    address: signer,
    arbiters: {
      general: {
        trustedOracle: {
          decodeDemand: () => ({ oracle: encodedOracle, data: "0xabcd" }),
          arbitrateMany,
        },
      },
    },
  } as unknown as AlkahestClient;
  return { client, arbitrateMany };
}

describe("TrustedOracleClient", () => {
  it("does not touch the SDK when confirmation is denied", async () => {
    const store = new MemoryStore();
    const { client, arbitrateMany } = sdk();
    const oracle = new TrustedOracleClient({ client, receiptStore: store, network: "anvil", confirmer: async () => false });

    await expect(oracle.arbitrate({ fulfillmentUid, decision: true })).resolves.toEqual({ executed: false });
    expect(arbitrateMany).not.toHaveBeenCalled();
    expect(store.receipts.at(-1)?.phase).toBe("cancelled");
  });

  it("uses the one-shot unarbitrated listener and records the transaction", async () => {
    const store = new MemoryStore();
    const { client, arbitrateMany } = sdk();
    const oracle = new TrustedOracleClient({ client, receiptStore: store, network: "anvil", confirmer: async () => true });

    const result = await oracle.arbitrate({ fulfillmentUid, decision: true });

    expect(result.executed).toBe(true);
    expect(result.transactionHash).toMatch(/^0x[b]{64}$/);
    expect(arbitrateMany).toHaveBeenCalledWith(expect.any(Function), { mode: "pastUnarbitrated" });
    expect(store.receipts.at(-1)?.command.executable).toBe("alkahest-sdk");
    expect(store.receipts.at(-1)?.phase).toBe("succeeded");
  });

  it("bounds the public-chain request query when a start block is provided", async () => {
    const { client, arbitrateMany } = sdk();
    const oracle = new TrustedOracleClient({
      client,
      receiptStore: new MemoryStore(),
      network: "sepolia",
      confirmer: async () => true,
    });

    await oracle.arbitrate({
      fulfillmentUid,
      decision: true,
      fromBlock: 11328361n,
      existingDecisionVerifiedAbsent: true,
    });

    expect(arbitrateMany).toHaveBeenCalledWith(expect.any(Function), {
      mode: "past",
      fromBlock: 11328361n,
    });
  });

  it("rejects bounded arbitration without a verified duplicate-decision check", async () => {
    const { client, arbitrateMany } = sdk();
    const oracle = new TrustedOracleClient({
      client,
      receiptStore: new MemoryStore(),
      network: "sepolia",
      confirmer: async () => true,
    });

    await expect(
      oracle.arbitrate({ fulfillmentUid, decision: true, fromBlock: 11328361n }),
    ).rejects.toThrow(/verified absence/);
    expect(arbitrateMany).not.toHaveBeenCalled();
  });

  it("rejects a request whose encoded oracle differs from the SDK signer", async () => {
    const store = new MemoryStore();
    const { client } = sdk(otherOracle);
    const oracle = new TrustedOracleClient({ client, receiptStore: store, network: "anvil", confirmer: async () => true });

    await expect(oracle.arbitrate({ fulfillmentUid, decision: true })).rejects.toThrow(/does not match SDK signer/);
    expect(store.receipts.at(-1)?.phase).toBe("failed");
  });
});
