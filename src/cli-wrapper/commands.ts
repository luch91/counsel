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
});
export type CreateEscrowInput = z.infer<typeof createEscrowInputSchema>;

export const fulfillEscrowInputSchema = z.object({
  escrowUid: uidSchema,
  fulfillment: z.string().trim().min(1),
  oracle: addressSchema,
});
export type FulfillEscrowInput = z.infer<typeof fulfillEscrowInputSchema>;

export const collectEscrowInputSchema = z.object({
  escrowUid: uidSchema,
  fulfillmentUid: uidSchema,
});
export type CollectEscrowInput = z.infer<typeof collectEscrowInputSchema>;

export const arbitrateEscrowInputSchema = z.object({
  escrowUid: z.union([uidSchema, z.literal("all")]),
  auto: z.boolean().default(false),
});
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
  return command(args);
}

export function fulfillEscrowCommand(input: FulfillEscrowInput): NlaCommand {
  const parsed = fulfillEscrowInputSchema.parse(input);
  return command([
    "escrow:fulfill",
    "--escrow-uid", parsed.escrowUid,
    "--fulfillment", parsed.fulfillment,
    "--oracle", parsed.oracle,
  ]);
}

export function collectEscrowCommand(input: CollectEscrowInput): NlaCommand {
  const parsed = collectEscrowInputSchema.parse(input);
  return command([
    "escrow:collect",
    "--escrow-uid", parsed.escrowUid,
    "--fulfillment-uid", parsed.fulfillmentUid,
  ]);
}

export function arbitrateEscrowCommand(input: ArbitrateEscrowInput): NlaCommand {
  const parsed = arbitrateEscrowInputSchema.parse(input);
  const args = ["escrow:arbitrate", "--escrow-uid", parsed.escrowUid];
  if (parsed.auto) args.push("--auto");
  return command(args);
}

export function statusCommand(escrowUid: string): NlaCommand {
  return command(["escrow:status", "--escrow-uid", uidSchema.parse(escrowUid)]);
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
  const normalized = output.toLowerCase();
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

function assertNoPrivateKey(args: string[]): void {
  if (args.some((argument) => argument.toLowerCase().includes("private-key"))) {
    throw new Error("Counsel refuses private-key arguments; configure signing in the NLA wallet session.");
  }
}

function quoteArg(value: string): string {
  return /^[a-zA-Z0-9_./:=+-]+$/.test(value) ? value : JSON.stringify(value);
}
