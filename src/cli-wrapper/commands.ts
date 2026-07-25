import { z } from "zod";

export const SAFE_NETWORKS = ["anvil", "sepolia", "base-sepolia"] as const;
export const safeNetworkSchema = z.enum(SAFE_NETWORKS);
export type SafeNetwork = z.infer<typeof safeNetworkSchema>;

const addressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/, "Invalid EVM address");
const uidSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/, "Invalid escrow UID");
const amountSchema = z
  .string()
  .regex(/^\d+$/, "Amount must be an integer in the token's smallest unit")
  .refine(
    (value) => !/^\d+$/.test(value) || BigInt(value) > 0n,
    "Amount must be positive",
  );

const runtimeOptionsSchema = z.object({
  deployment: z.string().trim().min(1).optional(),
  rpcUrl: z.string().url().optional(),
});
export type RuntimeOptions = z.infer<typeof runtimeOptionsSchema>;
export type StatusOptions = Pick<RuntimeOptions, "deployment">;

export interface NlaCommand {
  executable: "nla";
  args: string[];
  display: string;
}

export const createEscrowInputSchema = z.object({
  demand: z.string().trim().min(1),
  amount: amountSchema,
  token: addressSchema,
  oracle: addressSchema,
  arbitrationProvider: z.enum(["OpenAI", "Anthropic", "OpenRouter"]).optional(),
  arbitrationModel: z.string().trim().min(1).optional(),
  arbitrationPrompt: z.string().trim().min(1).optional(),
}).merge(runtimeOptionsSchema);
export type CreateEscrowInput = z.infer<typeof createEscrowInputSchema>;

export const fulfillEscrowInputSchema = z.object({
  escrowUid: uidSchema,
  fulfillment: z.string().trim().min(1),
  oracle: addressSchema,
}).merge(runtimeOptionsSchema);
export type FulfillEscrowInput = z.infer<typeof fulfillEscrowInputSchema>;

export const collectEscrowInputSchema = z.object({
  escrowUid: uidSchema,
  fulfillmentUid: uidSchema,
}).merge(runtimeOptionsSchema);
export type CollectEscrowInput = z.infer<typeof collectEscrowInputSchema>;

export const arbitrateEscrowInputSchema = z.object({
  escrowUid: z.union([uidSchema, z.literal("all")]),
  auto: z.boolean().default(false),
}).merge(runtimeOptionsSchema);
export type ArbitrateEscrowInput = z.input<typeof arbitrateEscrowInputSchema>;

export function createEscrowCommand(input: CreateEscrowInput): NlaCommand {
  const parsed = createEscrowInputSchema.parse(input);
  const args = [
    "escrow:create",
    "--demand", parsed.demand,
    "--amount", parsed.amount,
    "--token", parsed.token,
    "--oracle", parsed.oracle,
  ];
  addOptional(args, "--arbitration-provider", parsed.arbitrationProvider);
  addOptional(args, "--arbitration-model", parsed.arbitrationModel);
  addOptional(args, "--arbitration-prompt", parsed.arbitrationPrompt);
  addRuntimeOptions(args, parsed);
  return command(args);
}

export function fulfillEscrowCommand(input: FulfillEscrowInput): NlaCommand {
  const parsed = fulfillEscrowInputSchema.parse(input);
  const args = [
    "escrow:fulfill",
    "--escrow-uid", parsed.escrowUid,
    "--fulfillment", parsed.fulfillment,
    "--oracle", parsed.oracle,
  ];
  addRuntimeOptions(args, parsed);
  return command(args);
}

export function collectEscrowCommand(input: CollectEscrowInput): NlaCommand {
  const parsed = collectEscrowInputSchema.parse(input);
  const args = [
    "escrow:collect",
    "--escrow-uid", parsed.escrowUid,
    "--fulfillment-uid", parsed.fulfillmentUid,
  ];
  addRuntimeOptions(args, parsed);
  return command(args);
}

export function arbitrateEscrowCommand(input: ArbitrateEscrowInput): NlaCommand {
  const parsed = arbitrateEscrowInputSchema.parse(input);
  const args = ["escrow:arbitrate", "--escrow-uid", parsed.escrowUid];
  if (parsed.auto) args.push("--auto");
  addRuntimeOptions(args, parsed);
  return command(args);
}

export function helpCommand(): NlaCommand {
  return command(["help"]);
}

export interface NlaCapabilities {
  arbitrate: boolean;
}

export function detectCapabilities(helpOutput: string): NlaCapabilities {
  return { arbitrate: /(^|\s)escrow:arbitrate(?:\s|$)/m.test(helpOutput) };
}

export function statusCommand(escrowUid: string, options: StatusOptions = {}): NlaCommand {
  const args = ["escrow:status", "--escrow-uid", uidSchema.parse(escrowUid)];
  addOptional(args, "--deployment", options.deployment);
  return command(args);
}

export function networkCommand(): NlaCommand {
  return command(["network"]);
}

export function walletShowCommand(): NlaCommand {
  return command(["wallet:show"]);
}

export function assertSafeNetwork(network: string): SafeNetwork {
  return safeNetworkSchema.parse(network);
}

export function detectNetwork(output: string): SafeNetwork | undefined {
  const normalized = output.replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "").toLowerCase();
  const current = normalized.match(
    /current\s+(?:environment|network)\s*:\s*(base-sepolia|sepolia|anvil)\b/,
  )?.[1];
  if (current) return safeNetworkSchema.parse(current);
  return SAFE_NETWORKS.find((network) =>
    new RegExp(`(^|[^a-z-])${network.replace("-", "\\-")}([^a-z-]|$)`).test(normalized),
  );
}

function command(args: string[]): NlaCommand {
  assertNoPrivateKey(args);
  return { executable: "nla", args, display: ["nla", ...args].map(quoteArg).join(" ") };
}

function addOptional(args: string[], flag: string, value: string | undefined): void {
  if (value !== undefined) args.push(flag, value);
}

function addRuntimeOptions(
  args: string[],
  options: { deployment?: string; rpcUrl?: string },
): void {
  addOptional(args, "--deployment", options.deployment);
  addOptional(args, "--rpc-url", options.rpcUrl);
}

function assertNoPrivateKey(args: string[]): void {
  if (args.some((argument) => argument.toLowerCase().includes("private-key"))) {
    throw new Error("Counsel refuses private-key arguments; configure signing in the NLA wallet session.");
  }
}

function quoteArg(value: string): string {
  return /^[a-zA-Z0-9_./:=+-]+$/.test(value) ? value : JSON.stringify(value);
}
