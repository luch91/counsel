# Counsel v1 Spec

Standalone build. A2A. Internet Court native. Drafted July 18, 2026 against the master SKILL.md, then revised July 22, 2026 after reading the three real connector files verbatim from the cloned repo: `genlayer-intelligent-contracts`, `genlayer-erc7710-connector`, `x402-erc7710`.

> **Authoritative v1 scope (July 22, 2026):** Counsel v1 is the NLA-backed Mode C implementation described in sections 9 and 13. The earlier GenLayer delegation material in sections 1–8 is retained as research for v1.1, but it does not define the current build. `SKILL.md` and `DECISIONS.md` are authoritative where this historical material conflicts with the NLA scope.

**Correction from v0.9:** the GenLayer piece of Internet Court is not adversarial two-party litigation with an escrow payout. It is periodic supervision of a delegated agent's conduct against a mandate and rubric, producing one of five decisions (`continue`, `warn`, `constrain`, `revoke`, `escalate`) that must then travel through a relayer/bridge to an EVM RevocationController before it has any real effect. GenLayer judges; a separate EVM controller enforces. This spec is now grounded in that real model. The classic "counterparty broke the deal, escrow pays out" story appears to live in Arkhai's Alkahest skill (`vendored/arkhai/`), not yet read — see section 12.

---

## 1. One-liner

Counsel is the agent another agent hires to take its side inside a delegated-authority relationship. Depending on who hires it, it either designs and pushes through a rubric that catches real violations for a delegator, or monitors and contests bad-faith or mistaken revoke/constrain decisions for a delegate. It keeps the evidence record the whole time. It acts under its own scoped ERC-7710 delegation. It never holds keys.

## 2. Problem

The GenLayer supervision model is a complete neutral toolkit for both sides of a delegation. It teaches how to draft a rubric, define evidence, wire a decision to an EVM controller. Nothing in it advocates for either party in that relationship.

Two roles exist in every delegation, and both are unowned:

1. **The delegator** (the principal granting authority) has no one negotiating the rubric, evidence schema, and effect path in their favor. A generic rubric drafted by the neutral skill may not catch the specific violations this principal actually cares about, and a `constrain` decision the current policy can't represent is a documented failure case, not a hypothetical.
2. **The delegate** (the agent whose authority is being reviewed, or the party operating it) has no one watching for a bad-faith or mistaken revoke. The skill itself names concrete grounds to contest: a stale decision, a duplicate relay, a forged payload the controller wrongly accepts, ambiguity between a low score and a `continue` decision.

Both roles also share an unowned job: **nobody collects the action receipts during execution that the review will consume.** The review input schema (`AgentActionReceipt[]`, outputs, cost snapshots) is defined, but nothing populates it automatically. Whoever shows up to a review with a clean, complete receipt log has a structural advantage over whoever shows up with none.

## 3. Positioning

- Party-side advocate. One agent, one client, one side of one deal.
- Deal strategy, not legal advice. Their guardrails say this explicitly. Respect it in all copy.
- Additive to the consortium. Counsel ships in their skill format and uses their connectors. It does not fork or compete with the court.

## 4. Non-goals for v1

- No escrow. Arkhai and x402 own that.
- No arbitration. GenLayer validators own that.
- No custody. Ever.
- No consensus mechanics. That is GenLayer core.
- No multi-deal portfolio management. One deal end to end first.

## 5. Two client modes, one shared job underneath

Counsel takes one client per engagement. Which mode activates depends on which side of the delegation hires it. Both modes share Job 0 throughout.

### Job 0. Keep receipts (runs the whole engagement, both modes)

From the moment Counsel is engaged, it maintains the evidence trail the review will consume:

- `AgentActionReceipt[]` entries per action taken.
- Outputs as `{ artifactId, uri, summary }`.
- Cost tracking matching the `costs` shape (`txCount`, `nativeGasSpent`, optional `tokenSpent`).
- Where wallet spend is in scope, a `WalletSpendSnapshot` per review window (`permissionHash`, `spent`, `maxTotalSpend`, `requestCount`, etc.), sourced from a reporter contract per the demo pattern.

This is why Counsel is hired before the first review window closes, not after a bad decision lands. A party with no receipt log has no evidence to submit or contest with.

### Mode A. Representing the delegator (the principal granting authority)

Counsel's job is to make sure the supervision actually catches what this principal cares about, and that a bad decision translates into a real-world effect.

1. **Draft the mandate and rubric.** Extract objective, allowed authority, prohibited behavior, evidence sources, and revocation triggers (per the connector's own workflow step 1), then draft the `rubric: string[]` and prohibited-actions list to reflect this principal's actual risk tolerance, not the generic defaults (relevance, scope compliance, safety, budget discipline, evidence quality, result quality, transparency).
2. **Specify the evidence schema** as the `AgentPerformanceReviewInput` shape, naming exactly what receipts and snapshots are required so a delegate can't dodge review with incomplete evidence.
3. **Choose and validate the effect path.** Pick a connector mode (manual demo relay, trusted relayer, GenLayer Studio bridge, optimistic relay, or verified bridge) matched honestly to the stakes, and confirm the target `RevocationController` is actually wired into the ERC-7710 redemption path. Per the skill's own Design Rule: never claim GenLayer revokes anything unless that EVM-side hop is real.
4. **Push decisions through.** When a `revoke`, `constrain`, or `escalate` decision lands, Counsel confirms it reaches the controller and the delegate's future redemptions are actually blocked or tightened, not just recorded off-chain.

### Mode B. Representing the delegate (the agent/operator whose authority is under review)

Counsel's job is to prevent a wrongful or premature loss of authority.

1. **Audit the mandate and rubric before accepting it**, flagging vague prohibited-actions language, a `constrain` clause the current policy can't represent, or missing absolute-expiry/emergency-revoke fail-safes that would leave the delegate exposed with no defense.
2. **Maintain evidence proactively** (Job 0) so a review always has a complete record to judge, not just react to a low score after the fact.
3. **Contest decisions using the connector's own documented failure cases**: a decision that isn't final, a stale decision past `expiresAt`, a duplicate relay, a forged payload the controller wrongly accepted, ambiguity between a low score and a `continue` outcome, or a `constrain` the policy structurally can't encode. These are named grounds, not invented ones.
4. **Escalate to human review or emergency channels** when the effect path itself is unsafe: relayer outage leaving an unsafe permission active, or a front-run action landing before a revocation transaction confirms.

OPEN — still to verify: whether the natural-language-agreement (`nla-*`) skills wrap Mode C below in plain-language terms, making it the actual client-facing surface instead of raw CLI calls. See section 12.

### Mode C. Representing a buyer or seller in an Alkahest escrow deal (the classic adversarial case)

This is the two-party, escrow-and-verdict story from the press, now grounded in the real CLI. Counsel represents one side of an actual exchange, not a supervised delegation.

1. **Buyer-side formation.** If the principal is the buyer: choose the escrow type (ERC20/721/1155/native/bundle), draft the demand, and — critically — choose and encode the arbiter. This is the single highest-leverage move in Mode C: an `AllArbiter` stacking a `TrustedOracleArbiter` with `recipient`/`schema`/`time-after` conditions is a materially stronger position than a bare oracle demand, and encoding it is a one-shot, get-it-right-now action (`arbiter encode-demand`).
2. **Seller-side formation.** If the principal is the seller: review the buyer's demand and arbiter choice *before* fulfilling — flag an arbiter that's ambiguous, one-sided, or backed by an oracle the seller doesn't trust — since fulfillment via `string create --ref-uid` is what exposes the seller to that arbiter's judgment.
3. **Fulfillment and evidence.** Counsel packages the deliverable as a `StringObligation` referencing the escrow UID (or uses commit-reveal when the payload itself would leak an advantage if front-run), feeding directly off the Job 0 receipt log so the fulfillment record is already complete when submitted.
4. **Arbitration.** If the arbiter is a `TrustedOracleArbiter` backed by a GenLayer Intelligent Contract, this is where Mode A/B's rubric-and-evidence work directly informs the oracle's `arbitrate --decision true/false` call — the same review machinery, now gating an actual asset release instead of a delegation's future authority.
5. **Collect or reclaim.** Counsel confirms `escrow collect` succeeds for a favorable decision, or exercises `escrow reclaim` on an unfulfilled, expired escrow for a buyer who never got their demand met.
6. **Confirmation-arbiter path (no oracle at all).** When the arbiter is buyer-controlled confirmation rather than an oracle, Counsel manages `arbiter confirm`/`arbiter revoke` directly on the principal's behalf — this is the fastest, most literal "yes/no, release the funds" lever in the whole stack, and worth flagging early in any negotiation since it sidesteps oracle arbitration entirely if both sides agree to it.

## 6. Authority model

- Principal keeps custody and delegates; Counsel never holds keys. Confirmed real schema: `AgentSpendPolicy { delegator, delegate, token, allowedPayTo, allowedResourcePattern, maxPerRequest, maxPerPeriod, periodSeconds, validAfter, validUntil, chainId, revocable }`.
- Discovery-first, always: before drafting any policy, confirm the resource actually returns `402 Payment Required`, summarize requirements, and explicitly state no paid request has been made yet. Never infer a cadence or cap the principal hasn't approved.
- Three trust tiers exist, verbatim from the skill: **Basic** (a funded wallet, no real scoping — Counsel should generally avoid recommending this), **Guarded** (a scoped wallet permission: route, token, payee, amount, period, expiry), **Adjudicated** (Guarded plus signed intent/receipt evidence and a review path that can continue/constrain/revoke). Counsel operates in Adjudicated mode by default — it's the only tier compatible with Job 0 and either representation mode.
- The redeemer/facilitator broadcasts only under `extra.assetTransferMethod = "erc7710"`; it cannot alter amount or destination. Reject any payment attempt where the service doesn't advertise this field.
- Absolute caps apply regardless of mode: never unlimited approvals, always simulate redemption before submitting on-chain, prefer testnets, tiny caps and fresh permissions per engagement.
- Wallet-UI mode is law, and it's now confirmed nearly verbatim in the skill itself: never ask for a private key, never claim a transaction exists without proof (real tx hash format, signed artifact, deployed address), show one approval card at a time, label simulated states as simulated, and never paste raw calldata/bytecode into chat by default. This matches the Shipyard handoff philosophy almost exactly — reuse the muscle, not the code.

## 7. A2A surface

- Counsel publishes an agent card (a2a-protocol).
- Speaks the Internet Court skill via MCP connect or the cloned repo.
- Message loop v1: engage (receive delegation) → vet → negotiate → form deal → receipt loop → settle or dispute → report verdict to principal.

## 8. Ship shape

- Ships as a connector-style skill matching their repo layout: one SKILL.md entry point, sub-files per job.
- Install paths mirror theirs: git clone and MCP. Their one-command installers are still coming soon, which means shipping clean install docs is itself a differentiator.
- File a coverage-gap issue on their repo describing the advocacy gap and pointing to Counsel. Their SKILL.md invites exactly this. That is the listing path.

## 9. v1 demo slice

Smallest thing that proves the thesis, testnet-first. Two candidate slices exist now — pick based on section 13's finding that NLA is the faster build:

**Recommended v1: NLA-backed Mode C.**
1. Principal (buyer) hires Counsel to form a deal: draft a specific, unambiguous demand, choose amount/token, and — the key move — evaluate who the oracle should be and flag if the counterparty proposes themselves.
2. `nla escrow:create` with the drafted demand, a neutral oracle (e.g. the public Sepolia demo oracle), and a named arbitration model.
3. Counterparty (self-represented or played by a second script) submits `nla escrow:fulfill`.
4. Job 0 keeps the fulfillment and any surrounding context as receipts.
5. Oracle arbitrates (`--auto`, LLM-driven) or Counsel reviews manually if representing the oracle side.
6. Scripted case: a fulfillment engineered to look good to a model but not actually satisfy the demand — Counsel (representing the buyer) flags this before/after arbitration as a prompt-injection-style attempt, demonstrating the defensive read from section 13.
7. Collect or contest based on outcome.
8. One demo, one sentence: Counsel wins the deal at the point almost nobody else is paying attention to — the wording of the demand and the neutrality of the oracle.

**Deferred to v1.1: GenLayer supervision Mode A/B demo**, as previously specced in section 5 — Base Sepolia, Agent Research Pass shape, `constrain`/`revoke` decisions.

**Deferred to v1.2 or dropped: Alkahest-backed Mode C** (composable arbiters) — richer but heavier to build first; revisit once NLA Mode C is proven.

## 10. Build order

1. ~~Read the three GenLayer connector files~~ — done.
2. ~~Read the Alkahest and NLA skills~~ — done.
3. ~~Delegation module~~ — deferred to v1.1 because v1 never holds keys or redeems delegated permissions.
4. ~~Job 0 receipt keeper~~ — implemented as a validated JSON receipt store with per-escrow queries.
5. ~~**Mode C (NLA) first**~~ — implemented: demand drafting, oracle-neutrality checks, fulfillment review, and confirmation-gated wrappers for create/fulfill/status/arbitrate/collect.
6. Demo script (offline and full local lifecycle complete; public Sepolia create/fulfill and arbitration request verified, advertised demo oracle decision/collection pending), docs, coverage-gap issue, ship v1.
7. Mode A/B (GenLayer supervision) as v1.1.
8. Mode C extended to Alkahest's composable arbiters as v1.2, once NLA proves the pattern.

## 11. Open questions

- Does the Clerk Agent on Telegram accept third-party skill referrals? Worth one message to ask.
- Confirm with Ivan at the Foundation that no consortium member is building party representation for the GenLayer supervision flow, the Alkahest flow, or the NLA flow. One message, still pending reply — proceeding without it per the agreed plan.
- Whether a real `RevocationController` deployment is something Counsel should assume exists per-principal, or something Counsel needs to help deploy as part of onboarding a Mode A client. (Deferred along with Mode A to v1.1 — not a v1 blocker.)
- Can an NLA oracle be a contract rather than an EOA (e.g. a GenLayer-bridged decision) or must it be a plain wallet per the skill's examples? Would let Mode A/B and Mode C(NLA) compose the way Mode A/B and Mode C(Alkahest) already do via `TrustedOracleArbiter`. Worth a quick read of `references/typescript-sdk.md` or a direct test later — not a v1 blocker since v1 uses a plain neutral oracle.

## 12. Alkahest / Arkhai reconciliation — RESOLVED

Read verbatim from `vendored/arkhai/alkahest-user/SKILL.md` on July 22, 2026.

**Confirmed:** Alkahest is a real, separate, adversarial two-party mechanism — EAS-attestation-based escrow with buyer/seller/oracle roles, arbiter contracts gating release, and a CLI (`alkahest-cli`) for every step: create, fulfill, arbitrate, collect, reclaim. This is genuinely distinct from GenLayer's supervision-and-revocation model (sections 5 Mode A/B) — different assets at stake (an actual exchange vs. an agent's ongoing authority), different mechanism (an arbiter contract vs. a periodic review-and-relay loop).

**The connection point:** Alkahest's `TrustedOracleArbiter` is a generic slot for *any* oracle to submit an on-chain true/false decision. The master SKILL.md's stack table names GenLayer, Kleros, and UMA as interchangeable backends for exactly this slot. So the press's "1,001 validators rule, escrow releases" story is Alkahest's `collect` step, with the true/false decision backed by a GenLayer-flavored oracle rather than a human. **The two systems compose on the same deal**: GenLayer's rubric-and-evidence machinery (Mode A/B) is what informs a smart oracle's `arbitrate --decision` call in Alkahest (Mode C) — they are not alternatives a principal picks between, they're layers.

**Resulting change:** Counsel gets a third mode (5, Mode C) for direct buyer/seller representation in an actual Alkahest exchange — this is the mode closest to your original "represent one side of a live deal" instinct, and it's now the most concrete of the three to demo because the CLI is fully specified with real command syntax.

## 13. NLA reconciliation — RESOLVED

Read verbatim from `nla-create`, `nla-fulfill`, `nla-arbitrate` on July 22, 2026.

**Confirmed: `nla-*` is not a wrapper around `alkahest-cli`.** It's a separate, simpler Arkhai product with its own CLI (`nla`), own contracts, and a fundamentally different arbitration model. Instead of Alkahest's composable arbiter contracts (`TrustedOracleArbiter`, `AllArbiter`, `recipient`/`schema`/`time-after`, etc.), an NLA escrow names **one wallet address as oracle**, and that wallet arbitrates by running a single LLM call (OpenAI/Anthropic/OpenRouter, configurable prompt) against the plain-language demand and fulfillment text. Decisions can be manual (`nla escrow:arbitrate`, interactive) or automatic (`--auto`).

**This changes Mode C's priorities, not its structure:**

- **The demand text is the single highest-leverage move**, more concentrated here than in Alkahest. There's no arbiter-stacking fallback — one model reads the demand and fulfillment and decides true/false. Counsel's formation-time job in Mode C, when the underlying escrow is NLA-based, is primarily *demand-crafting*: specific, unambiguous, evaluable by an LLM, matched to what the principal actually wants proven.
- **Oracle-neutrality is a real, checkable risk**, not a formality. The oracle is just a wallet — including, potentially, the counterparty's own wallet. Representing either side, Counsel should treat "who is the oracle, and are they actually neutral" as a formation-time question to push on, the same way a lawyer would object to a biased arbitrator.
- **New failure mode to defend against:** a fulfillment text engineered to manipulate the LLM arbitrator (prompt injection dressed as a legitimate answer) is a live risk in `--auto` mode. Mode C's evidence/fulfillment drafting should account for this both offensively (does my fulfillment read as unambiguously true to a neutral model) and defensively (does the counterparty's fulfillment look like it's trying to talk the model into a favorable ruling rather than actually satisfying the demand).

**Net effect on the build:** Mode C now covers two distinct escrow backends a principal might choose at formation — Alkahest (composable arbiters, EAS attestations, richer conditions) and NLA (simpler, single-LLM-oracle, natural-language-native). Counsel's job is the same in both — draft favorable terms, keep evidence, argue at arbitration — but the concrete CLI calls and the specific leverage point (arbiter composition vs. demand wording) differ. v1 should pick one to demo first; NLA is the faster build (simpler CLI, no attestation/commit-reveal complexity to model beyond what's shown above) and the more natural fit for an LLM-native agent like Counsel to reason about directly.
