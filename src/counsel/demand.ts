import { z } from "zod";

export const demandDraftInputSchema = z.object({
  deliverable: z.string().trim().min(1),
  acceptanceCriteria: z.array(z.string().trim().min(1)).min(1),
  evidenceRequired: z.array(z.string().trim().min(1)).default([]),
  deadline: z.string().trim().min(1).optional(),
  exclusions: z.array(z.string().trim().min(1)).default([]),
});

export type DemandDraftInput = z.input<typeof demandDraftInputSchema>;

export interface DemandDraft {
  demand: string;
  checklist: string[];
  warnings: string[];
}

export function draftDemand(input: DemandDraftInput): DemandDraft {
  const parsed = demandDraftInputSchema.parse(input);
  const clauses = [
    `Deliverable: ${sentence(parsed.deliverable)}`,
    `Acceptance criteria: ${parsed.acceptanceCriteria
      .map((criterion, index) => `${index + 1}) ${sentence(criterion)}`)
      .join(" ")}`,
  ];

  if (parsed.evidenceRequired.length > 0) {
    clauses.push(
      `Required evidence: ${parsed.evidenceRequired
        .map((evidence, index) => `${index + 1}) ${sentence(evidence)}`)
        .join(" ")}`,
    );
  }
  if (parsed.deadline) clauses.push(`Deadline: ${sentence(parsed.deadline)}`);
  if (parsed.exclusions.length > 0) {
    clauses.push(
      `Not accepted: ${parsed.exclusions
        .map((exclusion, index) => `${index + 1}) ${sentence(exclusion)}`)
        .join(" ")}`,
    );
  }
  clauses.push(
    "Decision rule: approve only if every acceptance criterion and required evidence item is satisfied; otherwise reject.",
  );

  const warnings: string[] = [];
  if (parsed.evidenceRequired.length === 0) {
    warnings.push("No evidence format is specified; add objective evidence where possible.");
  }
  if (!parsed.deadline) {
    warnings.push("No deadline is specified; time-sensitive performance may be ambiguous.");
  }

  return {
    demand: clauses.join("\n"),
    checklist: [
      ...parsed.acceptanceCriteria,
      ...parsed.evidenceRequired.map((item) => `Evidence: ${item}`),
    ],
    warnings,
  };
}

function sentence(value: string): string {
  const trimmed = value.trim();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}
