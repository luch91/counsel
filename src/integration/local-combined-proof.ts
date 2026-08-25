import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { makeClient, type ChainAddresses } from "alkahest-ts";
import { createPublicClient, createWalletClient, http, parseAbi, publicActions, type Address } from "viem";
import { foundry } from "viem/chains";
import { Counsel } from "../agent/orchestrator.js";
import { CounselGenLayerClient, type GenLayerAddress, type GenLayerHash, type GenLayerReadClient, type GenLayerWriteClient } from "../genlayer/index.js";
import { NlaClient } from "../cli-wrapper/index.js";
import { draftDemand } from "../counsel/index.js";
import { JsonReceiptStore } from "../receipts/index.js";
import { arbitrateFromGenLayer } from "../agent/genlayer-bridge.js";
import { TrustedOracleClient } from "../sdk-wrapper/index.js";
import { GenLayerInternetCourtTransport, InternetCourtClient, type AgentPerformanceReviewInput } from "../internet-court/index.js";

class GlsimClient implements GenLayerReadClient, GenLayerWriteClient {
  constructor(private readonly url: string) {}

  private readonly sender = "0x0000000000000000000000000000000000000001";

  async request<T>(input: { method: string; params?: readonly unknown[] } | string, params: unknown = []): Promise<T> {
    const response = await fetch(this.url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: typeof input === "string" ? input : input.method, params: typeof input === "string" ? params : input.params ?? [] }) });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`GLSim HTTP ${response.status}: ${body}`);
    }
    const payload = await response.json() as { result?: T; error?: { message?: string } };
    if (payload.error) throw new Error(payload.error.message ?? "GLSim RPC error");
    return payload.result as T;
  }

  async deploy(codePath: string): Promise<{ contract_address: string; tx_hash: GenLayerHash }> {
    return this.request("sim_deploy", { code_path: codePath, sender: "0x0000000000000000000000000000000000000001" });
  }

  async readContract(input: Parameters<GenLayerReadClient["readContract"]>[0]): Promise<unknown> {
    const result = await this.request<{ result: unknown }>("sim_read", { to: input.address, method: input.functionName, args: [...input.args] });
    return result.result;
  }

  async writeContract(input: Parameters<GenLayerWriteClient["writeContract"]>[0]): Promise<GenLayerHash> {
    const args = input.args.map((value) => typeof value === "bigint" ? Number(value) : value);
    const result = await this.request<{ tx_hash: GenLayerHash }>("sim_call", { to: input.address, method: input.functionName, args, sender: this.sender });
    return result.tx_hash;
  }
}

if (process.env.COUNSEL_COMBINED_PROOF !== "1") {
  throw new Error("Set COUNSEL_COMBINED_PROOF=1 to run the combined local proof.");
}

const rpcUrl = process.env.NLA_LOCAL_RPC_URL ?? "http://127.0.0.1:8545";
const genlayerUrl = process.env.COUNSEL_GENLAYER_RPC_URL ?? "http://127.0.0.1:4000/api";
const deploymentPath = resolve(process.env.NLA_DEPLOYMENT_PATH ?? "data/anvil-deployment.json");
const contractPath = resolve("contracts/counsel_supervisor.py");
const publicClient = createPublicClient({ chain: foundry, transport: http(rpcUrl) });
const walletClient = createWalletClient({ chain: foundry, transport: http(rpcUrl) });
const accounts = await walletClient.getAddresses();
if (accounts.length < 2) throw new Error("Combined proof requires two unlocked Anvil accounts.");

const buyer = accounts[0] as Address;
const oracleAddress = accounts[1] as Address;
const seller = accounts[2] as Address;
const store = new JsonReceiptStore();

await import("./local-deploy.js");
const deployment = JSON.parse(await readFile(deploymentPath, "utf8")) as {
  addresses: ChainAddresses & { mockERC20A: Address };
};

const demand = draftDemand({
  deliverable: "Provide a public evidence reference.",
  acceptanceCriteria: ["The fulfillment includes an HTTPS evidence URL."],
  evidenceRequired: ["A public HTTPS evidence reference"],
  deadline: "Within this disposable local proof",
});
const fulfillmentText = "The fulfillment includes this HTTPS evidence URL: https://docs.genlayer.com";

const nla = new NlaClient({
  receiptStore: store,
  network: "anvil",
  confirmer: async ({ command }) => {
    console.log(`CONFIRMED: ${command.display}`);
    return true;
  },
});
const counsel = new Counsel({
  role: "buyer",
  goal: demand.demand,
  nla,
  receipts: store,
  buyerAddress: buyer,
  sellerAddress: seller,
  knownNeutralOracles: [oracleAddress],
});
await counsel.proposeDemand();
const oracleCheck = await counsel.checkOracle(oracleAddress);
if (!oracleCheck.safeToProceed) throw new Error("Combined proof oracle check did not pass.");

const creation = await counsel.prepareEscrowCreation({
  demand: demand.demand,
  amount: "1",
  token: deployment.addresses.mockERC20A,
  oracle: oracleAddress,
  deployment: deploymentPath,
  rpcUrl,
});
const escrowUid = creation.result?.result?.stdout.match(/UID:\s*(0x[a-fA-F0-9]{64})/)?.[1];
if (!escrowUid) throw new Error("Combined proof did not produce an escrow UID.");
console.log(`Escrow UID: ${escrowUid}`);

const fulfillmentReview = await counsel.reviewCounterpartyFulfillment({
  demand: demand.demand,
  fulfillment: fulfillmentText,
  criteria: demand.checklist,
});
if (fulfillmentReview.disposition === "block") throw new Error("Combined proof fulfillment was blocked.");
const fulfillment = await nla.fulfill({
  escrowUid,
  fulfillment: fulfillmentText,
  oracle: oracleAddress,
  deployment: deploymentPath,
  rpcUrl,
});
const fulfillmentUid = [...(fulfillment.result?.stdout ?? "").matchAll(/\bUID:\s*(0x[a-fA-F0-9]{64})/g)].at(-1)?.[1];
if (!fulfillmentUid) throw new Error("Combined proof did not produce a fulfillment UID.");
console.log(`Fulfillment UID: ${fulfillmentUid}`);

const genlayer = new GlsimClient(genlayerUrl);
const deployed = await genlayer.deploy(contractPath);
const supervisor = deployed.contract_address as GenLayerAddress;
console.log(`GenLayer supervisor: ${supervisor}`);
const genlayerClient = new CounselGenLayerClient({
  address: supervisor,
  readClient: genlayer,
  writeClient: genlayer,
  confirm: async () => true,
});
const supervisionInput = {
  chainId: 31337,
  escrowUid,
  fulfillmentUid,
  demand: demand.demand,
  fulfillment: fulfillmentText,
  evidenceReferences: ["https://docs.genlayer.com"],
  policyVersion: "counsel-1",
};
const courtInput: AgentPerformanceReviewInput = {
  mandateId: `escrow:${escrowUid}`,
  objective: demand.demand,
  authoritySummary: "Release the escrow only when the fulfillment meets the demand.",
  prohibitedActions: ["Release funds without a finalized review."],
  rubric: demand.checklist,
  reviewWindow: { startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 3600000).toISOString() },
  actionReceipts: [],
  outputs: [{ artifactId: fulfillmentUid, uri: "https://docs.genlayer.com", summary: fulfillmentText }],
  costs: { txCount: 2, nativeGasSpent: "0" },
  priorDecisions: [],
};
const courtTransport = new GenLayerInternetCourtTransport(genlayerClient, (input) => ({
  ...supervisionInput,
  demand: input.objective,
}));
const court = new InternetCourtClient({ transport: courtTransport, receipts: store, confirmer: async () => true });
const submitted = await court.submitReview(courtInput);
if (!submitted.executed || !submitted.submissionId) throw new Error("Internet Court review submission was not executed.");
const courtDecision = await court.readFinalizedDecision(submitted.submissionId);
if (courtDecision.decision !== "continue") {
  throw new Error(`Combined proof requires continue, received ${courtDecision.decision}.`);
}
console.log(`Internet Court decision: ${courtDecision.decision}`);

const oracleWallet = createWalletClient({
  account: oracleAddress,
  chain: foundry,
  transport: http(rpcUrl),
}).extend(publicActions);
const oracle = new TrustedOracleClient({
  client: makeClient(oracleWallet, deployment.addresses as ChainAddresses),
  receiptStore: store,
  network: "anvil",
  confirmer: async () => true,
});
await arbitrateFromGenLayer(
  {
    transactionId: submitted.submissionId as `0x${string}`,
    supervisionInput,
    fulfillmentUid: fulfillmentUid as `0x${string}`,
    existingDecisionVerifiedAbsent: true,
  },
  { genlayer: genlayerClient, oracle, receipts: store },
);

const erc20Abi = parseAbi(["function balanceOf(address) view returns (uint256)"]);
const before = await publicClient.readContract({ address: deployment.addresses.mockERC20A, abi: erc20Abi, functionName: "balanceOf", args: [buyer] });
const collection = await counsel.prepareCollection({ escrowUid, fulfillmentUid, deployment: deploymentPath, rpcUrl });
if (!collection.executed) throw new Error("Combined proof collection did not execute.");
const after = await publicClient.readContract({ address: deployment.addresses.mockERC20A, abi: erc20Abi, functionName: "balanceOf", args: [buyer] });
if (after <= before) throw new Error(`Combined proof balance did not increase: ${before} -> ${after}.`);
console.log(`Collected. Recipient balance increased by ${after - before}.`);
console.log(`Receipts: ${(await store.list()).length}`);
