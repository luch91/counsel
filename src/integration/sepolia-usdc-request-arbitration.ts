import { contractAddresses, makeClient } from "alkahest-ts";
import { createWalletClient, http, publicActions } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { interactiveConfirmer } from "../cli-wrapper/confirm.js";

const privateKey = process.env.COUNSEL_ORACLE_PRIVATE_KEY;
if (!privateKey || !/^(0x)?[a-fA-F0-9]{64}$/.test(privateKey)) throw new Error("Set COUNSEL_ORACLE_PRIVATE_KEY locally.");
const oracle = (process.env.COUNSEL_SEPOLIA_ORACLE_ADDRESS ?? "0x43605143aD07537aD42158D31dFF51B2d035Ced3") as `0x${string}`;
const escrowUid = (process.env.COUNSEL_SEPOLIA_ESCROW_UID ?? "0x0938b107e40dc17473dacadb3b046a566e41acca42e452bdf5d1796ade5923b7") as `0x${string}`;
const fulfillmentUid = (process.env.COUNSEL_SEPOLIA_FULFILLMENT_UID ?? "0xb74e1a541a38732e2d0cfbe129c8783b80b75fb4df0cd60bcc2a3d25727e04d0") as `0x${string}`;
const rpcUrl = process.env.COUNSEL_SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";
const account = privateKeyToAccount((privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`) as `0x${string}`);
if (account.address.toLowerCase() !== oracle.toLowerCase()) throw new Error(`Key derives ${account.address}, not ${oracle}.`);
const chain = { ...sepolia, name: "Ethereum Sepolia" } as unknown as typeof sepolia;
const wallet = createWalletClient({ account, chain, transport: http(rpcUrl) }).extend(publicActions);
const client = makeClient(wallet, contractAddresses["Ethereum Sepolia"]);
const escrow = await client.erc20.escrow.nonTierable.getObligation(escrowUid);
const demand = escrow.data.demand as `0x${string}`;
const confirmed = await interactiveConfirmer({
  network: "sepolia",
  command: { executable: "alkahest-sdk", args: ["trusted-oracle:request"], display: `alkahest-sdk trusted-oracle:request --fulfillment-uid ${process.env.COUNSEL_SEPOLIA_FULFILLMENT_UID ?? "0xb74e1a541a38732e2d0cfbe129c8783b80b75fb4df0cd60bcc2a3d25727e04d0"}` },
  consequence: "Request oracle arbitration for the fulfilled Sepolia escrow and spend gas.",
});
if (!confirmed) throw new Error("Arbitration request was not confirmed.");
const hash = await client.arbiters.general.trustedOracle.requestArbitration(fulfillmentUid, oracle, demand);
const receipt = await wallet.waitForTransactionReceipt({ hash });
console.log(JSON.stringify({ requestHash: hash, blockNumber: receipt.blockNumber.toString(), escrowUid, fulfillmentUid, oracle }));
