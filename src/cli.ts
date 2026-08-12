#!/usr/bin/env node

import { draftDemand } from "./counsel/demand.js";
import { checkOracleNeutrality } from "./counsel/oracle.js";
import { reviewFulfillment } from "./counsel/fulfillment.js";

type ParsedArguments = Record<string, string | string[]>;

function parseArguments(args: string[]): ParsedArguments {
  const result: ParsedArguments = {};
  for (let index = 0; index < args.length; index += 1) {
    const token = args[index];
    if (!token?.startsWith("--")) throw new Error(`Unexpected argument: ${token ?? ""}`);
    const name = token.slice(2);
    let value = args[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for --${name}.`);
    let end = index + 1;
    while (end + 1 < args.length && !args[end + 1]?.startsWith("--")) {
      end += 1;
      value = `${value} ${args[end]}`;
    }
    index = end;
    const previous = result[name];
    result[name] = previous === undefined
      ? value
      : Array.isArray(previous)
        ? [...previous, value]
        : [previous, value];
  }
  return result;
}

function one(args: ParsedArguments, name: string, required = true): string | undefined {
  const value = args[name];
  if (Array.isArray(value)) throw new Error(`Use --${name} only once.`);
  if (required && !value) throw new Error(`Missing required option --${name}.`);
  return value;
}

function many(args: ParsedArguments, name: string): string[] {
  const value = args[name];
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

function usage(): string {
  return [
    "Counsel safety toolkit",
    "",
    "Commands:",
    "  counsel draft-demand --goal <text> [--criterion <text>] [--evidence <text>] [--deadline <text>]",
    "  counsel check-oracle --address <evm-address> [--buyer <evm-address>] [--seller <evm-address>] [--neutral <evm-address>]",
    "  counsel review-fulfillment --demand <text> --text <text> [--criterion <text>]",
    "",
    "These commands are read-only. State-changing escrow actions remain confirmation-gated through the typed clients.",
  ].join("\n");
}

async function main(): Promise<void> {
  const [command, ...rawOptions] = process.argv.slice(2);
  if (!command || command === "--help" || command === "-h") {
    console.log(usage());
    return;
  }
  const args = parseArguments(rawOptions);
  let result: unknown;
  switch (command) {
    case "draft-demand":
      result = draftDemand({
        deliverable: one(args, "goal")!,
        acceptanceCriteria: many(args, "criterion").length > 0 ? many(args, "criterion") : [one(args, "goal")!],
        evidenceRequired: many(args, "evidence"),
        deadline: one(args, "deadline", false),
      });
      break;
    case "check-oracle":
      result = checkOracleNeutrality({
        oracle: one(args, "address")!,
        buyer: one(args, "buyer", false),
        seller: one(args, "seller", false),
        ...(many(args, "neutral").length > 0 ? { knownNeutralOracles: many(args, "neutral") } : {}),
      });
      break;
    case "review-fulfillment":
      result = reviewFulfillment({
        demand: one(args, "demand")!,
        fulfillment: one(args, "text")!,
        criteria: many(args, "criterion"),
      });
      break;
    default:
      throw new Error(`Unknown command: ${command}\n\n${usage()}`);
  }
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
