import { z } from "zod";

export interface AlkahestCommand {
  executable: "alkahest";
  args: string[];
  display: string;
}

const address = z.string().regex(/^0x[a-fA-F0-9]{40}$/);
const uid = z.string().regex(/^0x[a-fA-F0-9]{64}$/);
const hex = z.string().regex(/^0x(?:[a-fA-F0-9]{2})*$/);
const unixTimestamp = z.string().regex(/^\d+$/);

export function escrowCommand(
  action: "create" | "wait" | "reclaim" | "get" | "collect",
  args: string[],
): AlkahestCommand {
  return command(["escrow", action, ...args]);
}

/**
 * Alkahest CLI creates fulfillment attestations through `string create`.
 * It has no `escrow fulfill` command.
 */
export function fulfillEscrow(item: string, refUid?: string): AlkahestCommand {
  const args = ["string", "create", "--item", z.string().min(1).parse(item)];
  if (refUid) args.push("--ref-uid", uid.parse(refUid));
  return command(args);
}

export function stringCreate(value: string, refUid?: string): AlkahestCommand {
  return fulfillEscrow(value, refUid);
}

export type ArbiterSpec =
  | { type: "trusted-oracle"; oracle: string; data?: string }
  | { type: "recipient"; recipient: string }
  | { type: "schema"; schema: string }
  | { type: "time-after"; time: string }
  | { type: "all" | "any"; demands: Array<{ arbiter: string; demand: string }> };

export function encodeArbiter(spec: ArbiterSpec): AlkahestCommand {
  const args = ["arbiter", "encode-demand", "--type", spec.type];
  switch (spec.type) {
    case "trusted-oracle":
      args.push("--oracle", address.parse(spec.oracle), "--data", hex.parse(spec.data ?? "0x"));
      break;
    case "recipient":
      args.push("--recipient", address.parse(spec.recipient));
      break;
    case "schema":
      args.push("--schema", uid.parse(spec.schema));
      break;
    case "time-after":
      args.push("--time", unixTimestamp.parse(spec.time));
      break;
    case "all":
    case "any": {
      if (spec.demands.length === 0) throw new Error("Composable arbiter requires at least one child.");
      const demands = spec.demands.map(({ arbiter, demand }) => ({
        arbiter: address.parse(arbiter),
        demand: hex.parse(demand),
      }));
      args.push("--demands", JSON.stringify(demands));
      break;
    }
  }
  return command(args);
}

/**
 * `oracleData` is the decoded `data` field of a TrustedOracle demand, not the
 * ABI-encoded TrustedOracle demand wrapper. The deployed arbiter keys a
 * decision by the fulfillment UID and this inner value.
 */
export function arbitrate(obligation: string, oracleData: string, decision: boolean): AlkahestCommand {
  return command([
    "arbiter", "arbitrate",
    "--obligation", uid.parse(obligation),
    "--demand", hex.parse(oracleData),
    "--decision", String(decision),
  ]);
}

export function confirm(
  fulfillment: string,
  escrow: string,
  type: "exclusive-revocable" | "exclusive-unrevocable" | "nonexclusive-revocable" | "nonexclusive-unrevocable",
): AlkahestCommand {
  return command(["arbiter", "confirm", "--fulfillment", uid.parse(fulfillment), "--escrow", uid.parse(escrow), "--type", type]);
}

export function revoke(
  fulfillment: string,
  escrow: string,
  type: "exclusive-revocable" | "nonexclusive-revocable",
): AlkahestCommand {
  return command(["arbiter", "revoke", "--fulfillment", uid.parse(fulfillment), "--escrow", uid.parse(escrow), "--type", type]);
}

function command(args: string[]): AlkahestCommand {
  if (args.some((item) => item.toLowerCase().includes("private-key"))) {
    throw new Error("Counsel refuses private-key arguments.");
  }
  return { executable: "alkahest", args, display: ["alkahest", ...args].map(quoteArg).join(" ") };
}

function quoteArg(value: string): string {
  return /^[a-zA-Z0-9_./:=+-]+$/.test(value) ? value : JSON.stringify(value);
}
