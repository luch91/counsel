import { readFile, mkdir, writeFile } from "node:fs/promises";
import solc from "solc";

const source = await readFile("contracts/agent_revocation_controller.sol", "utf8");
const input = {
  language: "Solidity",
  sources: { "agent_revocation_controller.sol": { content: source } },
  settings: { optimizer: { enabled: true, runs: 200 }, outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } },
};
const output = JSON.parse(solc.compile(JSON.stringify(input)));
const errors = output.errors?.filter((error) => error.severity === "error") ?? [];
if (errors.length) throw new Error(errors.map((error) => error.formattedMessage).join("\n"));
const contract = output.contracts["agent_revocation_controller.sol"].AgentRevocationController;
await mkdir("data", { recursive: true });
await writeFile("data/agent-revocation-artifact.json", JSON.stringify({ abi: contract.abi, evm: { bytecode: contract.evm.bytecode } }, null, 2));
console.log("Compiled contracts/agent_revocation_controller.sol to data/agent-revocation-artifact.json");
