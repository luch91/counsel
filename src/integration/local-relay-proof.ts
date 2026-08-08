import { readFile } from "node:fs/promises";
import { createPublicClient, createWalletClient, http, type Abi, type Address, type Hex } from "viem";
import { foundry } from "viem/chains";
import { interactiveConfirmer } from "../cli-wrapper/confirm.js";

if (process.env.COUNSEL_RELAY_PROOF !== "1") throw new Error("Set COUNSEL_RELAY_PROOF=1 to run the local relay proof.");
const approved = await interactiveConfirmer({
  command: {
    executable: "internet-court",
    args: ["relay", "local"],
    display: "internet-court relay local finalized decision",
  },
  network: "anvil",
  consequence: "Deploy the local controller and apply a finalized decision. This spends disposable Anvil gas.",
});
if (!approved) throw new Error("Relay proof cancelled before any chain action.");
const rpcUrl = process.env.NLA_LOCAL_RPC_URL ?? "http://127.0.0.1:8545";
const artifact = JSON.parse(await readFile("data/agent-revocation-artifact.json", "utf8")) as { abi: Abi; evm: { bytecode: { object: Hex } } };
const publicClient = createPublicClient({ chain: foundry, transport: http(rpcUrl) });
const accountClient = createWalletClient({ chain: foundry, transport: http(rpcUrl) });
const accounts = await accountClient.getAddresses();
if (accounts.length < 2) throw new Error("Relay proof requires owner and relayer Anvil accounts.");
const owner = accounts[0] as Address;
const relayer = accounts[1] as Address;
const wallet = createWalletClient({ account: owner, chain: foundry, transport: http(rpcUrl) });
const deployHash = await wallet.deployContract({ abi: artifact.abi, bytecode: artifact.evm.bytecode.object, args: [relayer] });
const deployReceipt = await publicClient.waitForTransactionReceipt({ hash: deployHash });
if (!deployReceipt.contractAddress) throw new Error("Relay controller deployment returned no address.");
const controller = deployReceipt.contractAddress;
const relayWallet = createWalletClient({ account: relayer, chain: foundry, transport: http(rpcUrl) });
const mandate = `0x${"a".repeat(64)}` as Hex;
const permission = `0x${"b".repeat(64)}` as Hex;
const constraints = `0x${"c".repeat(64)}` as Hex;
const expiry = BigInt(Math.floor(Date.now() / 1000) + 3600);
const args = [mandate, permission, 2, constraints, 1n, expiry] as const;
const tx = await relayWallet.writeContract({ address: controller, abi: artifact.abi, functionName: "applyGenLayerDecision", args });
await publicClient.waitForTransactionReceipt({ hash: tx });
const stored = await publicClient.readContract({ address: controller, abi: artifact.abi, functionName: "constraints", args: [permission] }) as Hex;
if (stored.toLowerCase() !== constraints.toLowerCase()) throw new Error("Constraint was not stored.");
let replayRejected = false;
try {
  const replayTx = await relayWallet.writeContract({ address: controller, abi: artifact.abi, functionName: "applyGenLayerDecision", args });
  replayRejected = (await publicClient.waitForTransactionReceipt({ hash: replayTx })).status === "reverted";
} catch { replayRejected = true; }
if (!replayRejected) throw new Error("Decision replay was not rejected.");
let ownerRejected = false;
try {
  const ownerTx = await wallet.writeContract({ address: controller, abi: artifact.abi, functionName: "applyGenLayerDecision", args: [mandate, permission, 3, constraints, 2n, expiry] });
  ownerRejected = (await publicClient.waitForTransactionReceipt({ hash: ownerTx })).status === "reverted";
} catch { ownerRejected = true; }
if (!ownerRejected) throw new Error("Non-relayer decision was not rejected.");
console.log(JSON.stringify({ controller, deployment: deployHash, constrain: tx, replayRejected, ownerRejected, permission, constraints }));
