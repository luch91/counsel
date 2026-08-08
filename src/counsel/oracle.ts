import { z } from "zod";

export const PUBLIC_SEPOLIA_ORACLE =
  "0xc5c132B69f57dAAAb75d9ebA86cab504b272Ccbc";

const addressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/, "Invalid EVM address");

export const oracleCheckInputSchema = z.object({
  oracle: addressSchema,
  buyer: addressSchema.optional(),
  seller: addressSchema.optional(),
  knownNeutralOracles: z.array(addressSchema).default([PUBLIC_SEPOLIA_ORACLE]),
});

export type OracleCheckInput = z.input<typeof oracleCheckInputSchema>;

/** Optional external identity or reputation lookup for affiliation risk. */
export type AffiliationResolver = (input: {
  oracle: string;
  buyer?: string;
  seller?: string;
}) => boolean;

export interface OracleCheck {
  status: "known-neutral" | "self-dealing" | "unverified";
  safeToProceed: boolean;
  reasons: string[];
  recommendation?: string;
}

export function checkOracleNeutrality(
  input: OracleCheckInput & { affiliationResolver?: AffiliationResolver },
): OracleCheck {
  const parsed = oracleCheckInputSchema.parse(input);
  const oracle = parsed.oracle.toLowerCase();
  const resolver = input.affiliationResolver;
  const roles = [
    parsed.buyer && { label: "buyer", address: parsed.buyer.toLowerCase() },
    parsed.seller && { label: "seller", address: parsed.seller.toLowerCase() },
  ].filter((role): role is { label: string; address: string } => Boolean(role));

  const matchingRole = roles.find((role) => role.address === oracle);
  if (matchingRole) {
    return {
      status: "self-dealing",
      safeToProceed: false,
      reasons: [`The proposed oracle is also the ${matchingRole.label}.`],
      recommendation: `Use a mutually trusted independent oracle, such as the public Sepolia demo oracle ${PUBLIC_SEPOLIA_ORACLE}, or record an explicit principal override.`,
    };
  }

  if (resolver?.({ oracle, buyer: parsed.buyer, seller: parsed.seller })) {
    return {
      status: "self-dealing",
      safeToProceed: false,
      reasons: ["An external affiliation resolver identified the oracle as counterparty-affiliated."],
      recommendation: "Use an independent oracle or obtain explicit principal approval after reviewing the affiliation evidence.",
    };
  }

  if (parsed.knownNeutralOracles.some((candidate) => candidate.toLowerCase() === oracle)) {
    return {
      status: "known-neutral",
      safeToProceed: true,
      reasons: ["The oracle appears in the engagement's known-neutral allowlist."],
    };
  }

  return {
    status: "unverified",
    safeToProceed: false,
    reasons: ["The oracle is not a counterparty, but its independence is not verified."],
    recommendation: "Verify the oracle operator and obtain explicit principal approval before creating the escrow.",
  };
}