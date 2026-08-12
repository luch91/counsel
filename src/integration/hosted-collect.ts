import { readFile } from "node:fs/promises";
import { makeClient, type ChainAddresses } from "alkahest-ts";
import { bytesToHex, createWalletClient, hexToBytes, http, publicActions, type Address } from "viem";
import { foundry } from "viem/chains";
import { CounselGenLayerClient, type GenLayerReadClient } from "../genlayer/index.js";
import { TrustedOracleClient } from "../sdk-wrapper/index.js";
import { JsonReceiptStore } from "../receipts/index.js";
import { arbitrateFromGenLayer } from "../agent/genlayer-bridge.js";
import { interactiveConfirmer } from "../cli-wrapper/confirm.js";


function rlpBytes(value: Uint8Array): Uint8Array {
  if (value.length === 1 && value[0] < 0x80) return value;
  const prefix = value.length < 56 ? Uint8Array.from([0x80 + value.length]) : Uint8Array.from([0xb7 + 1, value.length]);
  return Uint8Array.from([...prefix, ...value]);
}
function rlpList(items: Uint8Array[]): `0x${string}` {
  const body = Uint8Array.from(items.flatMap((item) => [...rlpBytes(item)]));
  const prefix = body.length < 56 ? Uint8Array.from([0xc0 + body.length]) : Uint8Array.from([0xf8 + 1, body.length]);
  return bytesToHex(Uint8Array.from([...prefix, ...body]));
}
function encodeCalldata(value: unknown): Uint8Array {
  const out: number[] = [];
  const varint = (n: number) => { do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n); };
  const visit = (v: unknown): void => {
    if (typeof v === "string") { const bytes = new TextEncoder().encode(v); varint((bytes.length << 3) | 4); out.push(...bytes); return; }
    if (Array.isArray(v)) { varint((v.length << 3) | 5); v.forEach(visit); return; }
    if (v && typeof v === "object") { const entries = Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)); varint((entries.length << 3) | 6); for (const [key, item] of entries) { const kb = new TextEncoder().encode(key); varint(kb.length); out.push(...kb); visit(item); } return; }
    throw new Error("Unsupported calldata value");
  };
  visit(value);
  return Uint8Array.from(out);
}

function decodeCalldataString(value: unknown): string {
  const encoded = typeof value === "string"
    ? value
    : value && typeof value === "object" && typeof (value as { data?: unknown }).data === "string"
      ? (value as { data: string }).data
      : undefined;
  if (!encoded) throw new Error(`Hosted read returned no encoded data: ${String(value)}`);
  const normalized = (encoded.startsWith("0x") ? encoded : `0x${encoded}`) as `0x${string}`;
  const bytes = hexToBytes(normalized); let offset = 0; let n = 0; let shift = 0;
  while (true) { const b = bytes[offset++]; n |= (b & 0x7f) << shift; if (!(b & 0x80)) break; shift += 7; }
  const type = n & 7; const length = n >>> 3; if (type !== 4) throw new Error(`Expected string calldata result, got type ${type}`);
  return new TextDecoder().decode(bytes.slice(offset, offset + length));
}
class HostedClient implements GenLayerReadClient {
  constructor(private readonly url: string) {}
  async request<T>(input: { method: string; params?: readonly unknown[] }): Promise<T> {
    const params = input.method === "gen_getTransactionStatus" && input.params?.[0] && typeof input.params[0] === "object" && "txId" in (input.params[0] as Record<string, unknown>)
      ? [(input.params[0] as Record<string, unknown>).txId]
      : input.params ?? [];
    const response = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: input.method, params }),
    });
    const payload = await response.json() as { result?: T; error?: { message?: string } };
    if (payload.error) throw new Error(payload.error.message ?? "Hosted Studio RPC error");
    if (input.method === "gen_getTransactionStatus" && typeof payload.result === "string") {
      return { status: payload.result } as T;
    }
    return payload.result as T;
  }
  async readContract(input: Parameters<GenLayerReadClient["readContract"]>[0]): Promise<unknown> {
    const encoded = rlpList([encodeCalldata({ method: input.functionName, args: [...input.args] }), Uint8Array.from([0])]);
    const raw = await this.request<string>({ method: "gen_call", params: [{ type: "read", to: input.address, from: "0xc02E0140C3d5B2B3582054519f694f50287e3C63", data: encoded, transaction_hash_variant: input.stateStatus === "accepted" ? "latest-nonfinal" : "latest-final" }] });
    return decodeCalldataString(raw);
  }
}

const escrowUid = (process.env.HOSTED_ESCROW_UID ?? "0x5bad1a805b598ec784d2774daf4567b6b43790912c5b916fcc6de807376929d5") as `0x${string}`;
const fulfillmentUid = (process.env.HOSTED_FULFILLMENT_UID ?? "0x8d8c9873bac4a444a1e952ab22df9154fbc2f22394d51965e44f86eda75f4ad6") as `0x${string}`;
const transactionId = (process.env.HOSTED_TX_ID ?? "0xc71b96fcec215cb160345029baf0817ba78138a80cdb1f3b7248b0c0b64f6357") as `0x${string}`;
const genlayerAddress = (process.env.HOSTED_CONTRACT ?? "0x975E83ed22f8ACA5BFd84237129E5669e19D0b6f") as `0x${string}`;
const chainId = Number(process.env.HOSTED_CHAIN_ID ?? "61999");
const localRpc = process.env.NLA_LOCAL_RPC_URL ?? "http://127.0.0.1:18545";
const input = { chainId, escrowUid, fulfillmentUid, demand: "Deliverable: Provide a public evidence reference. Acceptance criteria: The fulfillment includes an HTTPS evidence URL. Required evidence: A public HTTPS evidence reference. Deadline: Within this disposable local proof. Decision rule: approve only if every acceptance criterion and required evidence item is satisfied; otherwise reject.", fulfillment: "The fulfillment includes this HTTPS evidence URL: https://docs.genlayer.com", evidenceReferences: ["https://docs.genlayer.com"], policyVersion: "counsel-1" };
const hosted = new CounselGenLayerClient({ address: genlayerAddress, readClient: new HostedClient(process.env.HOSTED_RPC_URL ?? "https://studio.genlayer.com/api") });
const decision = await hosted.readFinalizedDecision(transactionId, input);
if (decision.decision?.verdict !== "approve") throw new Error(`Expected finalized approve, got ${decision.decision?.verdict ?? decision.finalityState}`);
const deployment = JSON.parse(await readFile("data/anvil-deployment.json", "utf8")) as { addresses: ChainAddresses };
const wallet = createWalletClient({ account: (process.env.NLA_ORACLE_ADDRESS ?? "0x70997970C51812dc3A010C7d01b50e0d17dc79C8") as Address, chain: foundry, transport: http(localRpc) }).extend(publicActions);
const receipts = new JsonReceiptStore();
const oracle = new TrustedOracleClient({ client: makeClient(wallet, deployment.addresses), receiptStore: receipts, network: "anvil", confirmer: interactiveConfirmer });
const result = await arbitrateFromGenLayer({ transactionId, supervisionInput: input, fulfillmentUid, existingDecisionVerifiedAbsent: true }, { genlayer: hosted, oracle, receipts });
console.log(JSON.stringify(result));
