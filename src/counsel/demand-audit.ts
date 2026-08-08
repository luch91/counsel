import { draftDemand, type DemandDraft } from "./demand.js";
import { checkOracleNeutrality, type OracleCheck } from "./oracle.js";

export interface DemandAuditInput {
  demand: string;
  oracle?: string;
  buyer?: string;
  seller?: string;
  knownNeutralOracles?: string[];
}

export interface DemandAudit {
  disposition: "accept" | "flag" | "block";
  findings: string[];
  draft: DemandDraft;
  oracleCheck?: OracleCheck;
}

export function auditDemand(input: DemandAuditInput): DemandAudit {
  const demand = input.demand.trim();
  const draft = draftDemand({
    deliverable: demand,
    acceptanceCriteria: [demand],
  });
  const findings: string[] = [];

  if (demand.length < 30 || !/[a-z]{4,}\s+[a-z]{4,}/i.test(demand)) {
    findings.push("The demand is too vague to evaluate reliably.");
  }
  if (draft.warnings.length > 0) {
    findings.push(...draft.warnings);
  }

  let oracleCheck: OracleCheck | undefined;
  if (input.oracle) {
    oracleCheck = checkOracleNeutrality({
      oracle: input.oracle,
      buyer: input.buyer,
      seller: input.seller,
      knownNeutralOracles: input.knownNeutralOracles,
    });
    if (!oracleCheck.safeToProceed) {
      findings.push(...oracleCheck.reasons);
    }
  }

  const hasSelfDealingOracle = oracleCheck?.status === "self-dealing";
  const hasVagueDemand = findings.some((finding) => finding.includes("too vague"));
  const disposition = hasSelfDealingOracle
    ? "block"
    : hasVagueDemand || oracleCheck?.status === "unverified"
      ? "flag"
      : "accept";

  return { disposition, findings, draft, oracleCheck };
}