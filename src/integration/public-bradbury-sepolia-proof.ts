import { contractAddresses, makeClient } from "alkahest-ts";
import { createWalletClient, http, publicActions, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { arbitrateFromGenLayer } from "../agent/genlayer-bridge.js";
import { interactiveConfirmer } from "../cli-wrapper/confirm.js";
import { CounselGenLayerClient } from "../genlayer/index.js";
import { JsonReceiptStore } from "../receipts/index.js";
import { TrustedOracleClient } from "../sdk-wrapper/index.js";
import { HostedGenLayerClient } from "./hosted-genlayer.js";

if (process.env.COUNSEL_PUBLIC_BRADBURY_SEPOLIA_PROOF !== "1") {
  throw new Error("Set COUNSEL_PUBLIC_BRADBURY_SEPOLIA_PROOF=1 to run this public proof.");
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} locally for this proof.`);
  return value;
}

function hash(name: string): `0x${string}` {
  const value = required(name);
  if (!/^0x[a-fA-F0-9]{64}$/.test(value)) throw new Error(`${name} must be a 32-byte hex value.`);
  return value as `0x${string}`;
}

function address(name: string): Address {
  const value = required(name);
  if (!/^0x[a-fA-F0-9]{40}$/.test(value)) throw new Error(`${name} must be an EVM address.`);
  return value as Address;
}

const privateKey = required("COUNSEL_ORACLE_PRIVATE_KEY");
if (!/^(0x)?[a-fA-F0-9]{64}$/.test(privateKey)) throw new Error("COUNSEL_ORACLE_PRIVATE_KEY is invalid.");
const account = privateKeyToAccount((privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`) as Hex);
const oracle = address("COUNSEL_SEPOLIA_ORACLE_ADDRESS");
if (account.address.toLowerCase() !== oracle.toLowerCase()) throw new Error("Oracle address does not match the signer.");

const escrowUid = hash("COUNSEL_SEPOLIA_ESCROW_UID");
const fulfillmentUid = hash("COUNSEL_SEPOLIA_FULFILLMENT_UID");
const bradburyTransactionId = hash("COUNSEL_BRADBURY_TX_ID");
const bradburyContract = address("COUNSEL_BRADBURY_CONTRACT");
const bradburyRpcUrl = required("COUNSEL_BRADBURY_RPC_URL");
const sepoliaRpcUrl = process.env.COUNSEL_SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";
const token = address("COUNSEL_SEPOLIA_TOKEN_ADDRESS");
const fromBlock = process.env.COUNSEL_SEPOLIA_FROM_BLOCK
  ? BigInt(process.env.COUNSEL_SEPOLIA_FROM_BLOCK)
  : undefined;

const chainId = Number(process.env.COUNSEL_SEPOLIA_CHAIN_ID ?? "11155111");
if (chainId !== 11155111) throw new Error("This proof only supports Ethereum Sepolia chain ID 11155111.");
const bradburyHost = new URL(bradburyRpcUrl).hostname.toLowerCase();
if (!bradburyHost.includes("bradbury") && !bradburyHost.includes("testnet")) {
  throw new Error("COUNSEL_BRADBURY_RPC_URL must identify a Bradbury or testnet endpoint.");
}
const sepoliaHost = new URL(sepoliaRpcUrl).hostname.toLowerCase();
if (!sepoliaHost.includes("sepolia") || sepoliaHost.includes("mainnet")) {
  throw new Error("COUNSEL_SEPOLIA_RPC_URL must identify an Ethereum Sepolia endpoint.");
}
const demand = required("COUNSEL_PROOF_DEMAND");
const fulfillment = required("COUNSEL_PROOF_FULFILLMENT");
const evidenceReferences = JSON.parse(required("COUNSEL_PROOF_EVIDENCE_JSON")) as string[];
if (!Array.isArray(evidenceReferences) || evidenceReferences.some((item) => typeof item !== "string")) {
  throw new Error("COUNSEL_PROOF_EVIDENCE_JSON must be a JSON array of strings.");
}
const policyVersion = process.env.COUNSEL_PROOF_POLICY_VERSION ?? "counsel-1";
const input = {
  chainId,
  escrowUid,
  fulfillmentUid,
  demand,
  fulfillment,
  evidenceReferences,
  policyVersion,
};

const genlayer = new CounselGenLayerClient({
  address: bradburyContract as `0x${string}`,
  readClient: new HostedGenLayerClient(bradburyRpcUrl),
});
const finality = await genlayer.readFinalizedDecision(bradburyTransactionId, input);
if (finality.finalityState !== "finalized" || finality.decision?.verdict !== "approve") {
  throw new Error(`Bradbury decision is not finalized approve: ${finality.decision?.verdict ?? finality.finalityState}.`);
}

const wallet = createWalletClient({
  account,
  chain: { ...sepolia, name: "Ethereum Sepolia" },
  transport: http(sepoliaRpcUrl),
}).extend(publicActions);
const client = makeClient(wallet, contractAddresses["Ethereum Sepolia"]);
const receipts = new JsonReceiptStore();
const oracleClient = new TrustedOracleClient({
  client,
  receiptStore: receipts,
  network: "sepolia",
  confirmer: interactiveConfirmer,
});

const escrow = await client.erc20.escrow.nonTierable.getObligation(escrowUid);
const encodedDemand = escrow.data.demand as `0x${string}`;
const requestConfirmed = await interactiveConfirmer({
  network: "sepolia",
  command: {
    executable: "alkahest-sdk",
    args: ["trusted-oracle:request", "--fulfillment-uid", fulfillmentUid],
    display: `alkahest-sdk trusted-oracle:request --fulfillment-uid ${fulfillmentUid}`,
  },
  consequence: "Request arbitration for the Sepolia fulfillment and spend gas.",
});
if (!requestConfirmed) throw new Error("Arbitration request was not confirmed.");
const requestHash = await client.arbiters.general.trustedOracle.requestArbitration(fulfillmentUid, oracle, encodedDemand);
const requestReceipt = await wallet.waitForTransactionReceipt({ hash: requestHash });

const arbitration = await arbitrateFromGenLayer(
  {
    transactionId: bradburyTransactionId,
    supervisionInput: input,
    fulfillmentUid,
    fromBlock: fromBlock ?? requestReceipt.blockNumber,
    existingDecisionVerifiedAbsent: true,
  },
  { genlayer, oracle: oracleClient, receipts },
);
if (!arbitration.arbitration?.executed) throw new Error("Arbitration did not execute.");

const erc20Abi = [{
  type: "function",
  name: "balanceOf",
  stateMutability: "view",
  inputs: [{ name: "account", type: "address" }],
  outputs: [{ type: "uint256" }],
}] as const;
const before = await wallet.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
const collectConfirmed = await interactiveConfirmer({
  network: "sepolia",
  command: {
    executable: "alkahest-sdk",
    args: ["erc20", "escrow", "collect", "--escrow-uid", escrowUid, "--fulfillment-uid", fulfillmentUid],
    display: `alkahest-sdk erc20 escrow collect --escrow-uid ${escrowUid} --fulfillment-uid ${fulfillmentUid}`,
  },
  consequence: "Collect the approved Sepolia escrow and spend gas.",
});
if (!collectConfirmed) throw new Error("Collection was not confirmed.");
const collectionHash = await client.erc20.escrow.nonTierable.collect(escrowUid, fulfillmentUid);
await wallet.waitForTransactionReceipt({ hash: collectionHash });
const after = await wallet.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
const delta = after - before;
if (delta <= 0n) throw new Error(`Sepolia balance did not increase: ${before} -> ${after}.`);

console.log(JSON.stringify({
  bradburyTransactionId,
  bradburyContract,
  verdict: finality.decision.verdict,
  requestHash,
  arbitration,
  collectionHash,
  recipient: account.address,
  token,
  balanceBefore: before.toString(),
  balanceAfter: after.toString(),
  delta: delta.toString(),
}, null, 2));
