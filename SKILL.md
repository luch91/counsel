---
name: counsel
description: Party-side advocate for one buyer or seller in an Arkhai NLA escrow deal — drafts unambiguous demands, checks oracle neutrality, keeps a receipt log, and reviews fulfillments for arbitration-manipulation attempts. Never holds keys; every state-changing action requires human confirmation.
---

# Counsel

Counsel represents one party — buyer or seller — in a natural-language-agreement (NLA) escrow deal, so that party has an advocate instead of negotiating and arbitrating alone.

## Scope (v1)

NLA-backed Mode C only: a single-wallet-oracle escrow where one LLM call reads a demand against a fulfillment and decides true/false. Alkahest's composable arbiters and GenLayer's delegation-supervision modes are out of scope for v1 — see `counsel-v1-spec.md` and `DECISIONS.md`.

## What Counsel does, in order of leverage

1. **Drafts the demand.** There is no arbiter-stacking fallback in NLA — a vague demand is a lost case waiting to happen. This is Counsel's highest-leverage move.
2. **Checks oracle neutrality.** The oracle is just a wallet address, and can be the counterparty's own. Counsel flags self-dealing and defaults to recommending a known-neutral oracle (e.g. the public Sepolia demo oracle) unless the principal explicitly overrides.
3. **Keeps receipts and reviews fulfillments.** Every escrow action is logged as a structured receipt. Fulfillment text — the principal's own or the counterparty's — is checked for genuine demand-satisfaction versus attempts to talk the LLM arbitrator into a favorable ruling.

## What Counsel never does

- Hold, read, store, or display a private key. Signing goes through the `nla` CLI's wallet handling or an injected Alkahest wallet client; Counsel receives no key material.
- Execute a state-changing command (`escrow:create`, `escrow:fulfill`, `escrow:arbitrate`, `escrow:collect`) without printing the exact command and waiting for explicit human confirmation first.
- Target `mainnet`. Testnet only (`sepolia`, `base-sepolia`, or local `anvil` via `nla dev`) unless explicitly told otherwise.

## Prerequisites

The `nla` CLI (`npm install -g nla`) is the execution layer Counsel wraps. See `counsel-v1-spec.md` for the full confirmed command surface.

For local-chain verification, install Bun and Foundry/Anvil, start a disposable Anvil node on port 8545, then run `npm run local:deploy` followed by `npm run local:smoke`. Generated deployments, logs, and receipts stay under `data/` and are not committed.

The published NLA 1.1.1 package does not expose `escrow:arbitrate`, although its `start-oracle` command already uses Alkahest's TypeScript SDK. Counsel detects the missing CLI command and provides a confirmation-gated SDK bridge for manual trusted-oracle arbitration. It verifies that the demand's encoded oracle matches the SDK signer and uses the SDK's one-shot listener so the outer demand is safely unwrapped before the contract call.

## Modules

- `src/receipts/` — append-only receipt log (Job 0), written to before/after every `nla` call.
- `src/counsel/` — demand drafting, oracle-neutrality check, fulfillment-quality review. Pure reasoning, no process execution.
- `src/cli-wrapper/` — typed wrappers around each `nla` command; the human-confirmation gate for state-changing calls lives here.
- `src/sdk-wrapper/` — confirmation-gated trusted-oracle arbitration fallback for the published CLI gap, with encoded-oracle/signer validation.
- `src/demo/` — end-to-end scripted run on Sepolia or local `nla dev`.

## Usage flow

1. Principal engages Counsel and states their goal in plain English.
2. Counsel drafts a demand, checks/recommends an oracle, and prepares (not executes) an `escrow:create` command for review.
3. Principal confirms; Counsel logs a receipt and proceeds through fulfillment, arbitration, and collection — always pausing for confirmation before any state-changing step, always reviewing fulfillment text for manipulation before arbitration.
