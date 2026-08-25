import { z } from "zod";
import type { SupervisionDecision, SupervisionEnvelope, SupervisionInputLike } from "../supervision/index.js";
import {
  createSupervisionEnvelope,
  supervisionDecisionSchema,
  type SupervisionFinality,
  type SupervisionVerdict,
} from "../supervision/index.js";

export type GenLayerHash = `0x${string}`;
export type GenLayerAddress = `0x${string}`;

export const counselSupervisorAbi = [
  {
    type: "function",
    name: "evaluate",
    stateMutability: "nonpayable",
    inputs: [
      { name: "input_hash", type: "string" },
      { name: "chain_id", type: "uint64" },
      { name: "escrow_uid", type: "string" },
      { name: "fulfillment_uid", type: "string" },
      { name: "demand", type: "string" },
      { name: "fulfillment", type: "string" },
      { name: "evidence_references_json", type: "string" },
      { name: "policy_version", type: "string" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "get_decision",
    stateMutability: "view",
    inputs: [{ name: "input_hash", type: "string" }],
    outputs: [{ name: "", type: "string" }],
  },
  {
    type: "function",
    name: "get_authorized_submitter",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
] as const;

export interface GenLayerReadClient {
  readContract(input: {
    address: GenLayerAddress;
    abi: typeof counselSupervisorAbi;
    functionName: "get_decision";
    args: readonly [string];
    stateStatus?: "accepted" | "finalized";
  }): Promise<unknown>;
  request<T>(input: { method: string; params?: readonly unknown[] }): Promise<T>;
}

export interface GenLayerWriteClient extends GenLayerReadClient {
  writeContract(input: {
    address: GenLayerAddress;
    abi: typeof counselSupervisorAbi;
    functionName: "evaluate";
    args: readonly [string, bigint, string, string, string, string, string, string];
  }): Promise<GenLayerHash>;
}

export interface GenLayerClientOptions {
  address: GenLayerAddress;
  readClient: GenLayerReadClient;
  writeClient?: GenLayerWriteClient;
  confirm?: (prompt: string) => Promise<boolean>;
}

export interface SubmittedSupervision {
  transactionId: GenLayerHash;
  envelope: SupervisionEnvelope;
}

export interface SupervisionFinalityResult {
  transactionId: GenLayerHash;
  finalityState: SupervisionFinality;
  status: string;
  decision?: SupervisionDecision;
}

const statusResponseSchema = z.object({
  status: z.string().min(1),
  statusCode: z.number().int().nonnegative().optional(),
});

const hashSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/);

export class CounselGenLayerClient {
  private readonly address: GenLayerAddress;
  private readonly readClient: GenLayerReadClient;
  private readonly writeClient?: GenLayerWriteClient;
  private readonly confirm?: (prompt: string) => Promise<boolean>;

  constructor(options: GenLayerClientOptions) {
    this.address = options.address;
    this.readClient = options.readClient;
    this.writeClient = options.writeClient;
    this.confirm = options.confirm;
  }

  async submitEvaluation(input: SupervisionInputLike): Promise<SubmittedSupervision> {
    if (!this.writeClient) throw new Error("A write client is required to submit supervision.");
    const envelope = createSupervisionEnvelope(input);
    const approved = await this.confirm?.(
      `Submit GenLayer supervision evaluation for input ${envelope.inputHash}. This spends gas.`,
    );
    if (approved !== true) throw new Error("GenLayer supervision submission was not confirmed.");

    const transactionId = await this.writeClient.writeContract({
      address: this.address,
      abi: counselSupervisorAbi,
      functionName: "evaluate",
      args: [
        envelope.inputHash,
        BigInt(envelope.input.chainId),
        envelope.input.escrowUid,
        envelope.input.fulfillmentUid,
        envelope.input.demand,
        envelope.input.fulfillment,
        JSON.stringify(envelope.input.evidenceReferences),
        envelope.input.policyVersion,
      ],
    });
    hashSchema.parse(transactionId);
    return { transactionId, envelope };
  }

  async readFinality(transactionId: GenLayerHash): Promise<SupervisionFinalityResult> {
    hashSchema.parse(transactionId);
    const raw = await this.readClient.request<unknown>({
      method: "gen_getTransactionStatus",
      params: [{ txId: transactionId }],
    });
    const status = statusResponseSchema.parse(raw);
    return {
      transactionId,
      status: status.status,
      finalityState: mapFinality(status.status),
    };
  }

  async readFinalizedDecision(
    transactionId: GenLayerHash,
    input: SupervisionInputLike,
  ): Promise<SupervisionFinalityResult> {
    const envelope = createSupervisionEnvelope(input);
    const finality = await this.readFinality(transactionId);
    if (finality.finalityState !== "finalized") return finality;

    const rawDecision = await this.readClient.readContract({
      address: this.address,
      abi: counselSupervisorAbi,
      functionName: "get_decision",
      args: [envelope.inputHash],
      stateStatus: "finalized",
    });
    if (typeof rawDecision !== "string" || rawDecision.length === 0) {
      throw new Error(`No finalized supervision decision exists for ${envelope.inputHash}.`);
    }
    const parsed = JSON.parse(rawDecision) as Record<string, unknown>;
    const decision = supervisionDecisionSchema.parse({
      ...parsed,
      policyVersion: parsed.policyVersion ?? parsed.policy_version,
      evidenceFindings: parsed.evidenceFindings ?? parsed.evidence_findings,
      inputHash: envelope.inputHash,
      transactionId,
      finalityState: "finalized",
    });
    return { ...finality, decision };
  }
}

function mapFinality(status: string): SupervisionFinality {
  switch (status.toUpperCase()) {
    case "FINALIZED":
      return "finalized";
    case "ACCEPTED":
      return "accepted";
    case "UNDETERMINED":
      return "undetermined";
    case "CANCELED":
    case "VALIDATORS_TIMEOUT":
    case "LEADER_TIMEOUT":
      return "failed";
    case "APPEAL_REVEALING":
    case "APPEAL_COMMITTING":
    case "READY_TO_FINALIZE":
      return "appealed";
    default:
      return "pending";
  }
}
