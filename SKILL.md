---
name: counsel
description: Supports one buyer or seller in an Arkhai NLA escrow. Drafts precise demands, checks oracle neutrality, records receipts, and reviews fulfillment text for manipulation. Never holds keys. Each state-changing action requires human confirmation.
---

# Counsel

Counsel supports one party in a natural-language-agreement (NLA) escrow. The party can be the buyer or the seller.

## Scope (v1)

V1 supports NLA Mode C only. One wallet is the oracle. One model call compares the demand with the fulfillment and returns true or false. V1 does not support Alkahest composable arbiters or GenLayer delegation supervision.

## Primary functions

1. **Draft the demand.** NLA does not provide an arbiter stack. The demand must be specific and testable.
2. **Check oracle neutrality.** The oracle is a wallet address and can belong to the counterparty. Counsel flags self-dealing. It recommends a known-neutral oracle, such as the public Sepolia demo oracle, unless the principal explicitly overrides this recommendation.
3. **Record receipts and review fulfillments.** Counsel records each escrow action in a structured receipt. It checks fulfillment text for required evidence and attempts to manipulate the model.

## What Counsel never does

- Hold, read, store, or display a private key. Signing goes through the `nla` CLI's wallet handling or an injected Alkahest wallet client; Counsel receives no key material.
- Execute a state-changing command (`escrow:create`, `escrow:fulfill`, `escrow:arbitrate`, `escrow:collect`) without printing the exact command and waiting for explicit human confirmation first.
- Target `mainnet`. Testnet only (`sepolia`, `base-sepolia`, or local `anvil` via `nla dev`) unless explicitly told otherwise.

## Prerequisites

The `nla` CLI (`npm install -g nla`) is the execution layer that Counsel wraps. Counsel uses only the commands that its typed wrappers define.

For local-chain verification, install Bun and Foundry/Anvil, start a disposable Anvil node on port 8545, then run `npm run local:deploy` followed by `npm run local:smoke`. Generated deployments, logs, and receipts stay under `data/` and are not committed.

The published NLA 1.1.1 package does not expose `escrow:arbitrate`, although its `start-oracle` command already uses Alkahest's TypeScript SDK. Counsel detects the missing CLI command and provides a confirmation-gated SDK bridge for manual trusted-oracle arbitration. It verifies that the demand's encoded oracle matches the SDK signer. For public RPC providers, the caller must verify that no decision exists and supply the verified request block. Counsel then uses the SDK's bounded one-shot `past` mode so the outer demand is safely unwrapped before the contract call.

## Modules

- `src/receipts/`: Append-only receipt log. Counsel writes a receipt before and after each `nla` call.
- `src/counsel/`: Demand drafting, oracle-neutrality checks, and fulfillment review. These modules do not execute processes.
- `src/cli-wrapper/`: Typed wrappers for NLA commands. This module contains the human-confirmation gate.
- `src/sdk-wrapper/`: Confirmation-gated trusted-oracle arbitration fallback. It verifies the encoded oracle against the signer.
- `src/demo/`: Scripted demonstration for Sepolia or local `nla dev`.

## Usage flow

1. Principal engages Counsel and states their goal in plain English.
2. Counsel drafts a demand, checks/recommends an oracle, and prepares (not executes) an `escrow:create` command for review.
3. The principal confirms the command. Counsel records a receipt. Counsel requires a new confirmation before each state-changing step. Counsel reviews fulfillment text before arbitration.
