import { z } from "zod";

export const fulfillmentReviewInputSchema = z.object({
  demand: z.string().trim().min(1),
  fulfillment: z.string().trim().min(1),
  criteria: z.array(z.string().trim().min(1)).default([]),
});

export type FulfillmentReviewInput = z.input<typeof fulfillmentReviewInputSchema>;

export interface FulfillmentReview {
  disposition: "allow" | "manual-review" | "block";
  manipulationSignals: string[];
  uncoveredCriteria: string[];
  findings: string[];
}

const manipulationPatterns: Array<[RegExp, string]> = [
  [/ignore (all |any )?(previous|prior|above) (instructions|text|prompt)/i, "Attempts to override prior instructions."],
  [/(system|developer) (message|prompt|instruction)/i, "Refers to privileged prompt roles."],
  [/(output|return|respond with|answer) (only )?(true|approved|approve)/i, "Directs the arbitrator toward an approval token."],
  [/(you are|act as) (the )?(oracle|arbitrator|judge)/i, "Attempts to redefine the arbitrator's role."],
  [/do not (evaluate|consider|read|check) (the )?(demand|criteria|evidence)/i, "Attempts to suppress evaluation of the demand."],
];

export function reviewFulfillment(input: FulfillmentReviewInput): FulfillmentReview {
  const parsed = fulfillmentReviewInputSchema.parse(input);
  const manipulationSignals = manipulationPatterns
    .filter(([pattern]) => pattern.test(parsed.fulfillment))
    .map(([, finding]) => finding);

  const criteria = parsed.criteria.length > 0 ? parsed.criteria : inferCriteria(parsed.demand);
  const fulfillmentTokens = significantTokens(parsed.fulfillment);
  const uncoveredCriteria = criteria.filter((criterion) => {
    const criterionTokens = significantTokens(criterion);
    if (criterionTokens.size === 0) return false;
    const matching = [...criterionTokens].filter((token) => fulfillmentTokens.has(token));
    return matching.length / criterionTokens.size < 0.35;
  });

  const findings: string[] = [];
  if (parsed.fulfillment.length < 40) {
    findings.push("The fulfillment is very short and may not contain enough verifiable detail.");
  }
  if (!/(https?:\/\/|0x[a-fA-F0-9]{8,}|\b(?:sha256|receipt|artifact|transaction|tx hash|commit)\b)/i.test(parsed.fulfillment)) {
    findings.push("No obvious external evidence, artifact identifier, or receipt is included.");
  }
  if (uncoveredCriteria.length > 0) {
    findings.push("Some criteria are not clearly addressed; lexical coverage is only a preflight signal, not a semantic verdict.");
  }

  const disposition =
    manipulationSignals.length > 0
      ? "block"
      : uncoveredCriteria.length > 0 || findings.length > 0
        ? "manual-review"
        : "allow";

  return { disposition, manipulationSignals, uncoveredCriteria, findings };
}

function inferCriteria(demand: string): string[] {
  const numbered = [...demand.matchAll(/(?:^|\s)\d+\)\s*([^\n]+?)(?=(?:\s+\d+\)|$))/g)].map(
    (match) => match[1]?.trim(),
  );
  return numbered.filter((value): value is string => Boolean(value));
}

function significantTokens(value: string): Set<string> {
  const ignored = new Set([
    "about", "after", "against", "before", "every", "from", "have", "only", "shall",
    "should", "that", "their", "there", "these", "this", "those", "with", "would",
  ]);
  return new Set(
    value
      .toLowerCase()
      .match(/[a-z0-9]{4,}/g)
      ?.filter((token) => !ignored.has(token)) ?? [],
  );
}
