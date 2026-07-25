import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { JsonReceiptStore } from "../src/receipts/index.js";

const createdDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(createdDirectories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe("JsonReceiptStore", () => {
  it("persists valid receipts and filters by escrow UID", async () => {
    const directory = await mkdtemp(join(tmpdir(), "counsel-receipts-"));
    createdDirectories.push(directory);
    const file = join(directory, "receipts.json");
    const store = new JsonReceiptStore(file);
    const escrowUid = `0x${"a".repeat(64)}`;
    const command = { executable: "nla" as const, args: ["network"], display: "nla network" };

    await Promise.all([
      store.append({ action: "network", phase: "prepared", command }),
      store.append({ action: "escrow-status", phase: "prepared", command, escrowUid }),
    ]);

    expect(await store.list()).toHaveLength(2);
    expect(await store.listByEscrow(escrowUid.toUpperCase())).toHaveLength(1);
    expect(JSON.parse(await readFile(file, "utf8"))).toHaveLength(2);
  });

  it("persists supervision binding fields without changing existing receipts", async () => {
    const directory = await mkdtemp(join(tmpdir(), "counsel-supervision-receipts-"));
    createdDirectories.push(directory);
    const store = new JsonReceiptStore(join(directory, "receipts.json"));
    const inputHash = `0x${"c".repeat(64)}`;
    const genlayerTransactionId = `0x${"d".repeat(64)}`;

    const receipt = await store.append({
      action: "supervision-finalized",
      phase: "succeeded",
      command: {
        executable: "genlayer",
        args: ["supervision:status", genlayerTransactionId],
        display: `genlayer supervision:status ${genlayerTransactionId}`,
      },
      escrowUid: `0x${"a".repeat(64)}`,
      inputHash,
      genlayerTransactionId,
    });

    expect(receipt.inputHash).toBe(inputHash);
    expect(receipt.genlayerTransactionId).toBe(genlayerTransactionId);
    expect(receipt.command.executable).toBe("genlayer");
  });
});
