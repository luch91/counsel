---
name: counsel
description: Supports one buyer or seller in an Arkhai NLA escrow. Drafts demands, checks oracle neutrality, reviews fulfillment text, coordinates confirmation-gated lifecycle actions, and records receipts. Never holds keys.
---

# Counsel

Counsel is an orchestrator and safety layer for one buyer or seller in an Arkhai Natural Language Agreement escrow.

## Operating model

Counsel is a safety-focused agreement, evidence, escrow, and adjudication coordinator for agent-assisted transactions. It follows seven stages:

1. **Intent:** The principal states a goal and selects the buyer or seller role.
2. **Demand:** Counsel drafts the deliverable, acceptance criteria, evidence requirements, deadline, and decision rule.
3. **Preflight:** Counsel checks oracle neutrality, reviews counterparty demands, and flags vague or manipulative fulfillment text.
4. **Escrow:** Counsel prepares NLA or Alkahest actions through confirmation-gated clients.
5. **Evidence:** Counsel binds the demand, fulfillment, evidence, escrow UID, and fulfillment UID into canonical supervision input.
6. **Adjudication:** GenLayer or a trusted oracle evaluates the fulfillment. Undetermined, mismatched, non-finalized, and cross-fulfillment results stop the flow.
7. **Settlement and record:** Counsel forwards only the verified decision, collects or rejects the escrow, verifies the balance change, and stores receipts.

Counsel is not a counterparty marketplace, identity or reputation registry, wallet custodian, autonomous payment agent, general negotiation protocol, or public court deployment.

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

Oracle neutrality supports an injected affiliation resolver for external identity or reputation data. The default behavior only checks exact counterparty matches and known-neutral addresses; genuine sybil or affiliation detection needs an external resolver. Studio integration remains opt-in. Bradbury public proof is complete for the tested byte adapter: the supervisor deployment and evaluation finalized, and `get_decision` returned `approve`. The Bradbury bridge destination proof is also complete: a finalized message reached a Base Sepolia `StringReceiver`, and `getMessageCount() == 1`. Mainnet remains out of scope.

The bridge proof found and corrected three integration issues in the tested deployment path: GenLayerJS object responses were accepted alongside `Map` responses, relay hashes were marked as used only after successful submission, and the tested local Base receiver dispatched verified packets to the configured application target. In the upstream hub-and-spoke design, the EVM `BridgeReceiver` stores EVM-to-GenLayer messages for polling, while the GenLayer receiver dispatches to the target Intelligent Contract. The upstream bridge pull request is pending.

## What Counsel never does

- Hold, read, store, or display a private key. Signing goes through the `nla` CLI's wallet handling or an injected Alkahest wallet client; Counsel receives no key material.
- Execute a state-changing command (`escrow:create`, `escrow:fulfill`, `escrow:arbitrate`, `escrow:collect`) without printing the exact command and waiting for explicit human confirmation first.
- Target `mainnet`. Testnet only (`sepolia`, `base-sepolia`, or local `anvil` via `nla dev`) unless explicitly told otherwise.

## Safety

Counsel refuses unsafe networks, shell interpolation, private-key arguments, unverified oracle choices, manipulative fulfillment text, and non-finalized approval-gated GenLayer decisions. The GenLayer supervisor binds evaluation writes to its deployer and rejects evidence references with credentials, explicit ports, or local addresses. Every state-changing client call uses its existing confirmation gate. Receipts are append-only.

## Verification

Run `npm run check` for typecheck, TypeScript tests, direct GenLayer tests, build, and the offline demo. Run the opt-in integration test only against a local GLSim or Studio endpoint configured as `studionet`.

Alkahest composable-arbiter command wrapping is implemented in src/alkahest-wrapper and AlkahestCounsel. It targets `alkahest-cli` v0.1.0 and its `alkahest` executable on Anvil only. The local Anvil proof is complete for stacked demand encoding, escrow creation, string fulfillment, full-wrapper trusted-oracle arbitration, collection with a positive balance delta, and expired escrow reclaim. The disposable signer was kept outside Counsel code. Public Alkahest deployment is not enabled.

## Internet Court adapter

Internet Court is a coordination skill. It does not provide a native court RPC or SDK. Counsel provides a protocol-neutral injected transport in `src/internet-court/`, plus `GenLayerInternetCourtTransport` for the existing supervisor client. It validates the official review envelope, requires confirmation before submission, stores receipts, and maps `continue`, `warn`, `constrain`, `revoke`, and `escalate` to safe Counsel dispositions. Pending or malformed decisions stop the flow. The repository also contains an opt-in local manual-relay proof with a minimal EVM revocation controller. It is limited to Anvil and does not claim a public Internet Court deployment or trustless bridge.

The official GenLayer bridge boilerplate is the starting point for a Bradbury connector. Bradbury uses RPC `https://rpc-bradbury.genlayer.com`, chain ID `4221`, and the `testnetBradbury` GenLayerJS chain. The bridge proof is complete. The combined proof is also complete: the finalized Bradbury Counsel decision returned `approve`, the result was forwarded through confirmation-gated Sepolia arbitration, collection succeeded, and the recipient balance increased by 1,000,000 USDC base units. Mainnet remains out of scope.
