---
name: counsel
description: Supports one buyer or seller in an Arkhai NLA escrow. Drafts demands, checks oracle neutrality, reviews fulfillment text, coordinates confirmation-gated lifecycle actions, and records receipts. Never holds keys.
---

# Counsel

Counsel is an orchestrator and safety layer for one buyer or seller in an Arkhai Natural Language Agreement escrow.

## Scope

The `Counsel` class in `src/agent/` coordinates demand drafting, oracle checks, fulfillment review, escrow actions, arbitration, collection, and receipt logging. It calls the existing typed clients. It does not replace them.

Buyer flow:

1. Draft a demand from the principal goal.
2. Check the oracle.
3. Prepare escrow creation.
4. Review the seller fulfillment.
5. Prepare arbitration or GenLayer supervision.
6. Prepare collection after a positive decision.

Seller flow:

1. Review the buyer demand.
2. Check the oracle choice.
3. Prepare fulfillment.
4. Review arbitration results before collection.

## GenLayer supervision

`contracts/counsel_supervisor.py` and `src/genlayer/` provide a GenLayer supervisor backend. `src/agent/genlayer-bridge.ts` maps finalized `approve` and `reject` decisions to boolean arbitration decisions. An `undetermined` result stops the flow and requires human review.

Hosted Studionet deployment and finalized evaluation proof are complete. Testnet Asimov and Testnet Bradbury remain out of scope. Public testnet proof is not complete.

## What Counsel never does

- Hold, read, store, or display a private key. Signing goes through the `nla` CLI's wallet handling or an injected Alkahest wallet client; Counsel receives no key material.
- Execute a state-changing command (`escrow:create`, `escrow:fulfill`, `escrow:arbitrate`, `escrow:collect`) without printing the exact command and waiting for explicit human confirmation first.
- Target `mainnet`. Testnet only (`sepolia`, `base-sepolia`, or local `anvil` via `nla dev`) unless explicitly told otherwise.

## Safety

Counsel refuses unsafe networks, shell interpolation, private-key arguments, unverified oracle choices, manipulative fulfillment text, and non-finalized approval-gated GenLayer decisions. Every state-changing client call uses its existing confirmation gate. Receipts are append-only.

## Verification

Run `npm run check` for typecheck, TypeScript tests, direct GenLayer tests, build, and the offline demo. Run the opt-in integration test only against a local GLSim or Studio endpoint configured as `studionet`.

Alkahest composable-arbiter support is not part of this scope.
