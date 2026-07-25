import { describe, expect, it } from "vitest";
import {
  assessSupervisionDecision,
  canonicalizeSupervisionInput,
  createSupervisionEnvelope,
  hashSupervisionInput,
  type SupervisionDecisionLike,
  type SupervisionInputLike,
} from "../src/supervision/index.js";

const escrowUid = `0x${"a".repeat(64)}` as const;
const fulfillmentUid = `0x${"b".repeat(64)}` as const;

function supervisionInput(overrides: Partial<SupervisionInputLike> = {}): SupervisionInputLike {
  return {
    chainId: 11155111,
    escrowUid,
    fulfillmentUid,
    demand: "Deliver the specified report.",
    fulfillment: "The report is available at the evidence URL.",
    evidenceReferences: ["https://example.com/report.pdf", `sha256:${"c".repeat(64)}`],
    policyVersion: "counsel-1",
    ...overrides,
  };
}

function decision(
  input: SupervisionInputLike,
  overrides: Partial<SupervisionDecisionLike> = {},
): SupervisionDecisionLike {
  return {
    verdict: "approve",
    inputHash: hashSupervisionInput(input),
    policyVersion: input.policyVersion,
    reason: "The supplied evidence meets each acceptance criterion.",
    evidenceFindings: ["The report URL and checksum are present."],
    transactionId: `0x${"d".repeat(64)}`,
    finalityState: "finalized",
    ...overrides,
  };
}

describe("supervision input binding", () => {
  it("creates the same canonical value for equivalent input", () => {
    const first = supervisionInput({
      escrowUid: `0x${escrowUid.slice(2).toUpperCase()}`,
      demand: "  Deliver the specified report.  ",
    });
    const second = supervisionInput();

    expect(canonicalizeSupervisionInput(first)).toBe(canonicalizeSupervisionInput(second));
    expect(hashSupervisionInput(first)).toBe(hashSupervisionInput(second));
  });

  it("changes the hash when a bound identifier changes", () => {
    const expected = supervisionInput();
    const differentChain = supervisionInput({ chainId: 84532 });
    const differentFulfillment = supervisionInput({ fulfillmentUid: `0x${"e".repeat(64)}` });

    expect(hashSupervisionInput(differentChain)).not.toBe(hashSupervisionInput(expected));
    expect(hashSupervisionInput(differentFulfillment)).not.toBe(hashSupervisionInput(expected));
  });

  it("uses a fixed canonical field order", () => {
    const envelope = createSupervisionEnvelope(supervisionInput());

    expect(Object.keys(JSON.parse(envelope.canonicalInput))).toEqual([
      "chainId",
      "escrowUid",
      "fulfillmentUid",
      "demand",
      "fulfillment",
      "evidenceReferences",
      "policyVersion",
    ]);
    expect(envelope.inputHash).toMatch(/^0x[a-f0-9]{64}$/);
  });

  it("rejects malformed UIDs and empty evidence references", () => {
    expect(() => createSupervisionEnvelope(supervisionInput({ escrowUid: "0x1234" }))).toThrow();
    expect(() => createSupervisionEnvelope(supervisionInput({ evidenceReferences: ["  "] }))).toThrow();
  });
});

describe("supervision decision assessment", () => {
  it("allows observation before finality without preparing arbitration", () => {
    const expectedInput = supervisionInput();
    const result = assessSupervisionDecision({
      mode: "observe",
      expectedInput,
      decision: decision(expectedInput, { finalityState: "accepted" }),
    });

    expect(result).toMatchObject({
      mode: "observe",
      finalityState: "accepted",
      readyForArbitration: false,
    });
    expect(result.arbitrationDecision).toBeUndefined();
  });

  it("rejects approval-gated use before finality", () => {
    const expectedInput = supervisionInput();

    expect(() =>
      assessSupervisionDecision({
        mode: "approval-gated",
        expectedInput,
        decision: decision(expectedInput, { finalityState: "accepted" }),
      }),
    ).toThrow(/requires a finalized decision/);
  });

  it("maps a finalized approval to true", () => {
    const expectedInput = supervisionInput();
    const result = assessSupervisionDecision({
      mode: "approval-gated",
      expectedInput,
      decision: decision(expectedInput),
    });

    expect(result.readyForArbitration).toBe(true);
    expect(result.arbitrationDecision).toBe(true);
  });

  it("maps a finalized rejection to false", () => {
    const expectedInput = supervisionInput();
    const result = assessSupervisionDecision({
      mode: "approval-gated",
      expectedInput,
      decision: decision(expectedInput, { verdict: "reject" }),
    });

    expect(result.readyForArbitration).toBe(true);
    expect(result.arbitrationDecision).toBe(false);
  });

  it("does not prepare arbitration for an undetermined verdict", () => {
    const expectedInput = supervisionInput();
    const result = assessSupervisionDecision({
      mode: "approval-gated",
      expectedInput,
      decision: decision(expectedInput, { verdict: "undetermined" }),
    });

    expect(result.readyForArbitration).toBe(false);
    expect(result.arbitrationDecision).toBeUndefined();
  });

  it("rejects an input hash mismatch", () => {
    const expectedInput = supervisionInput();

    expect(() =>
      assessSupervisionDecision({
        mode: "approval-gated",
        expectedInput,
        decision: decision(expectedInput, { inputHash: `0x${"f".repeat(64)}` }),
      }),
    ).toThrow(/does not match expected hash/);
  });

  it("rejects a decision bound to a different chain", () => {
    const expectedInput = supervisionInput();
    const otherChainInput = supervisionInput({ chainId: 84532 });

    expect(() =>
      assessSupervisionDecision({
        mode: "approval-gated",
        expectedInput,
        decision: decision(otherChainInput),
      }),
    ).toThrow(/does not match expected hash/);
  });

  it("rejects a decision bound to a different fulfillment", () => {
    const expectedInput = supervisionInput();
    const otherFulfillmentInput = supervisionInput({
      fulfillmentUid: `0x${"e".repeat(64)}`,
    });

    expect(() =>
      assessSupervisionDecision({
        mode: "approval-gated",
        expectedInput,
        decision: decision(otherFulfillmentInput),
      }),
    ).toThrow(/does not match expected hash/);
  });

  it("rejects a policy mismatch", () => {
    const expectedInput = supervisionInput();

    expect(() =>
      assessSupervisionDecision({
        mode: "approval-gated",
        expectedInput,
        decision: decision(expectedInput, { policyVersion: "counsel-2" }),
      }),
    ).toThrow(/does not match expected policy/);
  });
});
