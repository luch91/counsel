import { contractAddresses, makeClient } from "alkahest-ts";
import { createWalletClient, http, publicActions, type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { interactiveConfirmer } from "../cli-wrapper/confirm.js";

const privateKey = process.env.COUNSEL_ORACLE_PRIVATE_KEY;
if (!privateKey || !/^(0x)?[a-fA-F0-9]{64}$/.test(privateKey)) throw new Error("Set COUNSEL_ORACLE_PRIVATE_KEY locally.");
const token = (process.env.COUNSEL_SEPOLIA_TOKEN_ADDRESS ?? "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238") as Address;
const escrowUid = (process.env.COUNSEL_SEPOLIA_ESCROW_UID ?? "0x0938b107e40dc17473dacadb3b046a566e41acca42e452bdf5d1796ade5923b7") as `0x${string}`;
const fulfillmentUid = (process.env.COUNSEL_SEPOLIA_FULFILLMENT_UID ?? "0xb74e1a541a38732e2d0cfbe129c8783b80b75fb4df0cd60bcc2a3d25727e04d0") as `0x${string}`;
const rpcUrl = process.env.COUNSEL_SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";
const account = privateKeyToAccount((privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`) as `0x${string}`);
const chain = { ...sepolia, name: "Ethereum Sepolia" } as unknown as typeof sepolia;
const wallet = createWalletClient({ account, chain, transport: http(rpcUrl) }).extend(publicActions);
const client = makeClient(wallet, contractAddresses["Ethereum Sepolia"]);
const erc20Abi = [{ type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "account", type: "address" }], outputs: [{ type: "uint256" }] }] as const;
const before = await wallet.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
const confirmed = await interactiveConfirmer({
  network: "sepolia",
  command: { executable: "alkahest-sdk", args: ["erc20", "escrow", "collect"], display: `alkahest-sdk erc20 escrow collect --escrow-uid ${escrowUid} --fulfillment-uid ${fulfillmentUid}` },
  consequence: "Transfer the approved USDC escrow to the fulfillment recipient and spend gas.",
});
if (!confirmed) throw new Error("Collection was not confirmed.");
const hash = await client.erc20.escrow.nonTierable.collect(escrowUid, fulfillmentUid);
await wallet.waitForTransactionReceipt({ hash });
const after = await wallet.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [account.address] });
console.log(JSON.stringify({ collectionHash: hash, recipient: account.address, token, before: before.toString(), after: after.toString(), delta: (after - before).toString() }));
