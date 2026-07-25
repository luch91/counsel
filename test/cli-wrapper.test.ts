import { describe, expect, it, vi } from "vitest";
import type { NewReceipt, Receipt, ReceiptStore } from "../src/receipts/index.js";
import {
  NlaClient,
  createEscrowCommand,
  detectNetwork,
  detectCapabilities,
  resolveSpawnInvocation,
  type CommandRunner,
} from "../src/cli-wrapper/index.js";

const token = "0x3333333333333333333333333333333333333333";
const oracle = "0x4444444444444444444444444444444444444444";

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

describe("NLA commands", () => {
  it("builds argument arrays without shell interpolation", () => {
    const command = createEscrowCommand({
      demand: "Deliver report; echo unsafe",
      amount: "1000000",
      token,
      oracle,
    });
    expect(command.executable).toBe("nla");
    expect(command.args[2]).toBe("Deliver report; echo unsafe");
    expect(command.display).toContain('"Deliver report; echo unsafe"');
  });

  it("rejects fractional token amounts", () => {
    expect(() =>
      createEscrowCommand({ demand: "Deliver", amount: "1.5", token, oracle }),
    ).toThrow(/smallest unit/);
  });

  it("detects supported networks without confusing base-sepolia with sepolia", () => {
    expect(detectNetwork("Current network: base-sepolia")).toBe("base-sepolia");
  });

  it("prioritizes the current environment over the available environment list", () => {
    expect(
      detectNetwork("Current environment:\u001b[0m \u001b[32msepolia\u001b[0m\nAvailable environments:\n  anvil\n  sepolia\n  base-sepolia"),
    ).toBe("sepolia");
  });

  it("detects arbitration support from the installed CLI help surface", () => {
    expect(detectCapabilities("escrow:create  Create\nescrow:arbitrate  Arbitrate").arbitrate).toBe(true);
    expect(detectCapabilities("escrow:create  Create\nescrow:collect  Collect").arbitrate).toBe(false);
  });

  it("invokes the NLA Bun client directly on Windows without a shell", () => {
    const command = createEscrowCommand({ demand: "Deliver", amount: "1", token, oracle });
    const invocation = resolveSpawnInvocation(command, "win32", { APPDATA: "C:\\Users\\test\\AppData\\Roaming" });
    expect(invocation.executable).toMatch(/node_modules[\\/]bun[\\/]bin[\\/]bun\.exe$/);
    expect(invocation.args[0]).toMatch(/node_modules[\\/]nla[\\/]dist[\\/]cli[\\/]client[\\/]create-escrow\.js$/);
    expect(invocation.args.slice(1)).toEqual(command.args.slice(1));
  });
});

describe("NlaClient confirmation gate", () => {
  it("records cancellation and never runs the mutation when confirmation is denied", async () => {
    const store = new MemoryStore();
    const runner = vi.fn<CommandRunner>(async (command) => ({
      exitCode: 0,
      stdout: command.args[0] === "network" ? "Current network: sepolia" : "created",
      stderr: "",
    }));
    const client = new NlaClient({
      receiptStore: store,
      network: "sepolia",
      runner,
      confirmer: async () => false,
    });

    const result = await client.create({ demand: "Deliver", amount: "1", token, oracle });

    expect(result.executed).toBe(false);
    expect(runner).toHaveBeenCalledTimes(1);
    expect(store.receipts.some((receipt) => receipt.phase === "cancelled")).toBe(true);
  });

  it("prints the prepared request to the confirmer and logs success", async () => {
    const store = new MemoryStore();
    const confirmer = vi.fn(async () => true);
    const runner: CommandRunner = async (command) => ({
      exitCode: 0,
      stdout: command.args[0] === "network" ? "Current network: anvil" : "Escrow UID: 0xabc",
      stderr: "",
    });
    const client = new NlaClient({ receiptStore: store, network: "anvil", runner, confirmer });

    const result = await client.create({ demand: "Deliver", amount: "1", token, oracle });

    expect(result.executed).toBe(true);
    expect(confirmer).toHaveBeenCalledWith(expect.objectContaining({ network: "anvil" }));
    expect(store.receipts.map((receipt) => receipt.phase)).toContain("confirmed");
    expect(store.receipts.map((receipt) => receipt.phase)).toContain("succeeded");
  });

  it("fails closed when the active CLI network differs", async () => {
    const store = new MemoryStore();
    const client = new NlaClient({
      receiptStore: store,
      network: "sepolia",
      runner: async () => ({ exitCode: 0, stdout: "Current network: anvil", stderr: "" }),
      confirmer: async () => true,
    });
    await expect(client.create({ demand: "Deliver", amount: "1", token, oracle })).rejects.toThrow(
      /expected sepolia/,
    );
  });

  it("refuses arbitration before confirmation when the installed CLI lacks the command", async () => {
    const store = new MemoryStore();
    const confirmer = vi.fn(async () => true);
    const client = new NlaClient({
      receiptStore: store,
      network: "anvil",
      runner: async () => ({ exitCode: 0, stdout: "escrow:create\nescrow:collect", stderr: "" }),
      confirmer,
    });
    await expect(
      client.arbitrate({ escrowUid: `0x${"a".repeat(64)}`, auto: false }),
    ).rejects.toThrow(/does not support escrow:arbitrate/);
    expect(confirmer).not.toHaveBeenCalled();
  });
});
