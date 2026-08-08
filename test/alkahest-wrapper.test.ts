import { describe, expect, it } from "vitest";
import { encodeArbiter } from "../src/alkahest-wrapper/commands.js";
import { AlkahestClient } from "../src/alkahest-wrapper/client.js";

describe("Alkahest wrapper", () => {
  it("encodes a stacked all arbiter", () => {
    const command = encodeArbiter({
      type: "all",
      demands: [
        { arbiter: "0x1111111111111111111111111111111111111111", demand: "0x1234" },
        { arbiter: "0x2222222222222222222222222222222222222222", demand: "0xabcd" },
      ],
    });
    expect(command.executable).toBe("alkahest");
    expect(command.args).toContain("--type");
    expect(command.args).toContain("all");
    expect(command.display).toContain("--demands");
  });

  it("uses the installed CLI flags for fulfillment and arbitration", async () => {
    const calls: string[][] = [];
    const client = new AlkahestClient({
      network: "anvil",
      receiptStore: { append: async () => undefined } as never,
      confirmer: async () => true,
      runner: async (command) => {
        calls.push(command.args);
        return { exitCode: 0, stdout: "", stderr: "" };
      },
    });
    const uid = `0x${"1".repeat(64)}`;
    await client.fulfill("Proof text", uid);
    await client.arbitrate(uid, "0x", true);
    await client.reclaim(["--uid", uid, "--erc20"]);
    expect(calls[0]).toEqual(["string", "create", "--item", "Proof text", "--ref-uid", uid]);
    expect(calls[1]).toEqual(["arbiter", "arbitrate", "--obligation", uid, "--demand", "0x", "--decision", "true"]);
    expect(calls[2]).toEqual(["escrow", "reclaim", "--uid", uid, "--erc20"]);
  });

  it("does not execute a mutation when confirmation is denied", async () => {
    let calls = 0;
    const client = new AlkahestClient({
      network: "anvil",
      receiptStore: { append: async () => undefined } as never,
      confirmer: async () => false,
      runner: async () => { calls += 1; return { exitCode: 0, stdout: "", stderr: "" }; },
    });
    const result = await client.collect(["--escrow-uid", "0x" + "1".repeat(64)]);
    expect(result).toBeUndefined();
    expect(calls).toBe(0);
  });
});
