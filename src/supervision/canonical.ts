import { createHash } from "node:crypto";
import {
  supervisionInputSchema,
  type SupervisionEnvelope,
  type SupervisionInput,
  type SupervisionInputLike,
} from "./types.js";

export function canonicalizeSupervisionInput(input: SupervisionInputLike): string {
  const parsed = supervisionInputSchema.parse(input);
  return JSON.stringify(canonicalFields(parsed));
}

export function hashSupervisionInput(input: SupervisionInputLike): `0x${string}` {
  const canonicalInput = canonicalizeSupervisionInput(input);
  return `0x${createHash("sha256").update(canonicalInput, "utf8").digest("hex")}`;
}

export function createSupervisionEnvelope(input: SupervisionInputLike): SupervisionEnvelope {
  const parsed = supervisionInputSchema.parse(input);
  const canonicalInput = JSON.stringify(canonicalFields(parsed));
  const inputHash = `0x${createHash("sha256").update(canonicalInput, "utf8").digest("hex")}` as const;
  return { input: parsed, canonicalInput, inputHash };
}

function canonicalFields(input: SupervisionInput): SupervisionInput {
  return {
    chainId: input.chainId,
    escrowUid: input.escrowUid,
    fulfillmentUid: input.fulfillmentUid,
    demand: input.demand,
    fulfillment: input.fulfillment,
    evidenceReferences: [...input.evidenceReferences],
    policyVersion: input.policyVersion,
  };
}
