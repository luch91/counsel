import { contractAddresses, makeClient } from "alkahest-ts";
import { createWalletClient, http, publicActions } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { interactiveConfirmer } from "../cli-wrapper/confirm.js";
import { JsonReceiptStore } from "../receipts/index.js";
import { TrustedOracleClient } from "../sdk-wrapper/index.js";

const key = process.env.COUNSEL_ORACLE_PRIVATE_KEY;
if (!key || !/^(0x)?[a-fA-F0-9]{64}$/.test(key)) throw new Error("Set COUNSEL_ORACLE_PRIVATE_KEY locally.");
const account = privateKeyToAccount((key.startsWith("0x") ? key : `0x${key}`) as `0x${string}`);
const oracle = (process.env.COUNSEL_SEPOLIA_ORACLE_ADDRESS ?? account.address) as `0x${string}`;
if (account.address.toLowerCase() !== oracle.toLowerCase()) throw new Error("Oracle address does not match the signer.");
const fulfillmentUid = (process.env.COUNSEL_SEPOLIA_FULFILLMENT_UID ?? "0xb74e1a541a38732e2d0cfbe129c8783b80b75fb4df0cd60bcc2a3d25727e04d0") as `0x${string}`;
const rpcUrl = process.env.COUNSEL_SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";
const fromBlock = process.env.COUNSEL_SEPOLIA_FROM_BLOCK ? BigInt(process.env.COUNSEL_SEPOLIA_FROM_BLOCK) : undefined;
const wallet = createWalletClient({ account, chain: sepolia, transport: http(rpcUrl) }).extend(publicActions);
const client = makeClient(wallet, contractAddresses["Ethereum Sepolia"]);
const oracleClient = new TrustedOracleClient({ client, receiptStore: new JsonReceiptStore(), network: "sepolia", confirmer: interactiveConfirmer });
const result = await oracleClient.arbitrate({
  fulfillmentUid,
  decision: true,
  fromBlock,
  existingDecisionVerifiedAbsent: fromBlock === undefined ? undefined : true,
});
console.log(JSON.stringify({ oracle, fulfillmentUid, result }));
