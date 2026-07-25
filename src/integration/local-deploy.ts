import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { contracts, fixtures } from "alkahest-ts";
import {
  createPublicClient,
  createWalletClient,
  http,
  parseEther,
  publicActions,
  type Abi,
  type Address,
  type Hex,
} from "viem";
import { foundry } from "viem/chains";

const rpcUrl = process.env.NLA_LOCAL_RPC_URL ?? "http://127.0.0.1:8545";
const outputPath = resolve(process.env.NLA_DEPLOYMENT_PATH ?? "data/anvil-deployment.json");
const publicClient = createPublicClient({ chain: foundry, transport: http(rpcUrl) });
const accountClient = createWalletClient({ chain: foundry, transport: http(rpcUrl) });
const accounts = await accountClient.getAddresses();
if (accounts.length < 2) throw new Error("Local integration requires at least two unlocked Anvil accounts.");

const deployer = accounts[0] as Address;
const wallet = createWalletClient({ account: deployer, chain: foundry, transport: http(rpcUrl) })
  .extend(publicActions);
const addresses: Record<string, Address> = {};

async function deploy(name: string, abi: Abi, bytecode: Hex, args: readonly unknown[] = []): Promise<Address> {
  process.stdout.write(`Deploying ${name}... `);
  const hash = await wallet.deployContract({ abi, bytecode, args } as never);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (!receipt.contractAddress) throw new Error(`${name} deployment returned no contract address.`);
  console.log(receipt.contractAddress);
  return receipt.contractAddress;
}

addresses.easSchemaRegistry = await deploy(
  "EAS Schema Registry",
  fixtures.SchemaRegistry.abi as Abi,
  fixtures.SchemaRegistry.bytecode.object as Hex,
);
addresses.eas = await deploy(
  "EAS",
  fixtures.EAS.abi as Abi,
  fixtures.EAS.bytecode.object as Hex,
  [addresses.easSchemaRegistry],
);
addresses.trustedOracleArbiter = await deploy(
  "Trusted Oracle Arbiter",
  contracts.TrustedOracleArbiter.abi.abi as Abi,
  contracts.TrustedOracleArbiter.abi.bytecode.object as Hex,
  [addresses.eas],
);
addresses.commitRevealObligation = await deploy(
  "Commit Reveal Obligation",
  contracts.CommitRevealObligation.abi.abi as Abi,
  contracts.CommitRevealObligation.abi.bytecode.object as Hex,
  [addresses.eas, addresses.easSchemaRegistry, parseEther("0.1"), 3600n, deployer],
);
addresses.erc20EscrowObligation = await deploy(
  "ERC20 Escrow Obligation",
  contracts.ERC20EscrowObligation.abi.abi as Abi,
  contracts.ERC20EscrowObligation.abi.bytecode.object as Hex,
  [addresses.eas, addresses.easSchemaRegistry],
);
addresses.erc20PaymentObligation = await deploy(
  "ERC20 Payment Obligation",
  contracts.ERC20PaymentObligation.abi.abi as Abi,
  contracts.ERC20PaymentObligation.abi.bytecode.object as Hex,
  [addresses.eas, addresses.easSchemaRegistry],
);
addresses.erc20BarterUtils = await deploy(
  "ERC20 Barter Utils",
  contracts.ERC20BarterUtils.abi.abi as Abi,
  contracts.ERC20BarterUtils.abi.bytecode.object as Hex,
  [
    addresses.eas,
    addresses.erc20EscrowObligation,
    addresses.erc20PaymentObligation,
    ...Array(8).fill("0x0000000000000000000000000000000000000000"),
  ],
);
addresses.mockERC20A = await deploy(
  "Mock ERC20 Token A",
  fixtures.MockERC20Permit.abi as Abi,
  fixtures.MockERC20Permit.bytecode.object as Hex,
  ["Counsel Test Token", "CST"],
);

const deployment = {
  network: "localhost",
  chainId: foundry.id,
  rpcUrl,
  deployedAt: new Date().toISOString(),
  deployer,
  addresses,
};
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(deployment, null, 2)}\n`, "utf8");
console.log(`Deployment written to ${outputPath}`);
console.log(`Oracle test account: ${accounts[1]}`);
