# Counsel — Decisions Log

Running record of choices made during the build, most recent first. Every entry: what was decided, why, and what alternative was passed over. This file is updated at every phase checkpoint, not reconstructed after the fact.

---

## 2026-07-22 — Public Sepolia stops honestly at the advertised oracle

**Decision:** Preserve the first public run as create-and-fulfill verified but pending arbitration; do not collect, merge PR #1, or substitute Counsel's signer for the advertised neutral oracle.
**Why:** A fresh Sepolia-only wallet deployed disposable CST, created escrow `0x759c6343435006b68f545da6339dbb5e46e58a0281c4282ce4a58d6255a523a2`, and submitted fulfillment `0xb6243399b031c826decf00d61caa4d1e1b7ce985fe170a0d7c41a1d0e7e9e9d3`. The arbitration request is confirmed at transaction `0x8f46a9a523f0548b060675839d1774681e93c564784eaf6e21215aae1f304e58`, addressed to the documented public oracle, but no `ArbitrationMade` event appeared after repeated polling. The oracle's visible outbound activity also appears stale. Collection without its positive decision would fail and claiming a full lifecycle would be false.
**Alternative considered:** Arbitrate with the fresh deal signer — rejected because contract authorization is keyed to the oracle encoded at formation, and replacing neutrality after formation is both impossible for this escrow and contrary to the test's purpose.

## 2026-07-22 — Parse the active NLA environment, not its menu

**Decision:** Strip ANSI terminal codes and prioritize `Current environment:` / `Current network:` when detecting NLA's active chain.
**Why:** On the first public attempt, NLA correctly printed Sepolia but also listed Anvil first under available environments. Counsel matched that menu item and refused the transaction. The refusal was safe, and the real colored output is now a regression test.
**Alternative considered:** Remove preflight network verification for Sepolia — rejected because the first public run is precisely where fail-closed chain verification matters most.

## 2026-07-22 — Bridge missing CLI arbitration through the pinned Alkahest SDK

**Decision:** When NLA 1.1.1 lacks `escrow:arbitrate`, use `alkahest-ts@0.7.2`'s one-shot `trustedOracle.arbitrateMany(..., { mode: "pastUnarbitrated" })` behind Counsel's existing confirmation and receipt boundary. Require the oracle encoded in the trusted-oracle demand to equal the actual SDK signer before returning a decision.
**Why:** NLA's own `start-oracle` uses this SDK listener, and the deployed contract ABI exposes `arbitrate(bytes32,bytes,bool)`. The listener correctly unwraps the outer `(oracle, data)` demand to the inner `data` required by the contract. A fresh Anvil run proved the full create → fulfill → arbitrate → collect loop on one chain, including a successful collection and a one-unit recipient token increase. The upstream packaging/docs defects are tracked at https://github.com/arkhai-io/natural-language-agreements/issues/9.
**Alternative considered:** Call the raw ABI directly or wait for a future CLI release — the raw call is viable but easier to misuse with the outer demand bytes, while waiting would leave an already-supported SDK path unused.

## 2026-07-22 — Adapt to the published NLA package, not only repository docs

**Decision:** Detect installed CLI capabilities from `nla help`, refuse unavailable manual arbitration before confirmation, pass per-command options only where NLA 1.1.1 actually accepts them, and on Windows invoke NLA's Bun client scripts directly without a shell.
**Why:** Local integration found three documentation/package mismatches: NLA 1.1.1 omits `escrow:arbitrate`, its status command rejects the documented global `--rpc-url` flag, and its Node parent process does not expose child output reliably through captured Windows pipes. Direct Bun execution preserves argument-array injection safety while returning the real UID and exit status.
**Alternative considered:** Keep wrapping the documented command surface and wait for upstream fixes — rejected because Counsel would report false success or fail after confirmation on the currently published package.

## 2026-07-22 — Reproducible local deployer for NLA 1.1.1

**Decision:** Add `npm run local:deploy` using the exact `alkahest-ts@0.7.2` version pinned by NLA, but supply the bundled five-argument CommitReveal constructor with Arkhai's tested local defaults: a 0.1 ETH bond, one-hour deadline, and local deployer as the slashed-bond recipient.
**Why:** Both NLA 1.1.1 and current upstream deployment source pass only two constructor arguments to an ABI that requires five, causing local deployment to fail mid-run. The workaround uses Anvil's unlocked accounts and never reads a private key.
**Alternative considered:** Patch the globally installed NLA package — rejected as non-reproducible and likely to be overwritten on upgrade.

## 2026-07-22 — Local integration checkpoint reached

**Decision:** Treat the local formation and fulfillment path as verified after a real Anvil run proved denied confirmation does not mutate, confirmed create returns an escrow UID, manipulation review blocks hostile text, confirmed fulfillment returns a commit-reveal UID, status is readable, receipts persist, all 15 unit tests pass, and `npm audit` reports zero vulnerabilities.
**Why:** This moves Counsel beyond mocks and the offline demo while stopping honestly at the installed package's missing arbitration capability and absent LLM provider key.
**Alternative considered:** Call the flow end-to-end despite no arbitration/collection — rejected; the verified boundary is create through pending arbitration.

## 2026-07-22 — Fail closed on network verification

**Decision:** Before any state-changing NLA call, run the read-only `nla network` command and require its detected network to exactly match the client-configured `anvil`, `sepolia`, or `base-sepolia` network.
**Why:** Merely omitting a `mainnet` option from Counsel's API does not protect against the external CLI already being switched to mainnet. Runtime verification closes that gap and also catches accidental testnet mismatches.
**Alternative considered:** Trust the configured network without checking the active CLI session — rejected because the two states can diverge.

## 2026-07-22 — Execute NLA with argument arrays, never a shell

**Decision:** Build each NLA command as an executable plus argument array and invoke it with `shell: false`; keep a separately quoted display form for human confirmation and receipts.
**Why:** Demand and fulfillment text are untrusted natural language and may contain shell metacharacters. Argument-array execution prevents those values from becoming commands while still showing the principal exactly what will run.
**Alternative considered:** Construct a command string and execute it through a shell — rejected as an injection risk.

## 2026-07-22 — Deterministic preflight review, not a second hidden arbiter

**Decision:** v1 fulfillment review uses transparent prompt-injection patterns, evidence signals, and lexical criterion coverage. It returns `allow`, `manual-review`, or `block` and explicitly does not claim a semantic arbitration verdict.
**Why:** Counsel needs a reliable defensive preflight without silently introducing another model/provider or pretending a heuristic can establish real-world fulfillment.
**Alternative considered:** Add an LLM API dependency to independently judge fulfillment — deferred until provider selection, cost, prompt, and evidence provenance can be made explicit to the principal.

## 2026-07-22 — First working v1 checkpoint

**Decision:** Treat the implementation as locally complete only after typecheck, 12 unit tests, build, offline demo, and Codex skill validation all pass.
**Why:** The scaffold previously had scripts but no source inputs or tests. A multi-signal checkpoint proves the modules compile and the safety gate behaves without requiring a funded wallet or live chain.
**Alternative considered:** Call the scaffold complete after compilation alone — rejected because confirmation, network mismatch, persistence, and manipulation detection require behavioral tests.

## 2026-07-22 — Add a standing decisions log

**Decision:** Maintain this file, updated continuously through the build rather than written once at the end.
**Why:** Requested directly by the principal (Judith) so the reasoning behind scaffold/architecture choices stays visible and auditable as the project grows, the same way Job 0 keeps receipts for escrow actions.
**Alternative considered:** Folding rationale into commit messages only — rejected since this isn't a git repo yet and commit messages don't get surfaced during an in-progress build.

## 2026-07-22 — v1 scope: NLA-backed Mode C only

**Decision:** Build only Mode C (buyer/seller representation in an Arkhai NLA escrow deal). Defer Alkahest composable-arbiter support (Mode C extended) and GenLayer supervision (Mode A/B) to v1.1/v1.2.
**Why:** Per `counsel-v1-spec.md` §9/§13 — NLA has a simpler CLI (no attestation/commit-reveal modeling needed beyond what's already specified), and its single-LLM-oracle model is the more natural fit for an LLM-native agent to reason about directly. Alkahest is richer but heavier; GenLayer supervision is a different problem (delegation/authority review, not adversarial escrow) with its own ERC-7710 safety core that isn't needed if Counsel never touches keys or delegated wallet permissions in v1.
**Alternative considered:** Building Alkahest-backed Mode C first (richer arbiter composition) — passed over per the spec's own build-order recommendation.

## 2026-07-22 — No delegation/ERC-7710 module in v1

**Decision:** Skip building a delegation-parsing safety core (`AgentSpendPolicy`, ERC-7710/7715 permission handling) for v1.
**Why:** That machinery exists to let Counsel *act under its own scoped delegation* for Mode A/B supervision. In NLA-backed Mode C, Counsel never holds keys and never redeems a delegated permission — it only prepares CLI commands for the principal's own wallet-backed `nla` session. Building the delegation module now would be speculative for a code path v1 doesn't exercise.
**Alternative considered:** Building it anyway for future-proofing — rejected per "don't design for hypothetical future requirements."

## 2026-07-22 — Receipt store: append-only JSON file, not SQLite

**Decision:** `src/receipts/store.ts` persists to `data/receipts.json` (gitignored) behind a small interface (`append`, `list`, `listByEscrow`), not a SQLite database.
**Why:** v1 demo scale is a handful of receipts per single-deal engagement — a JSON file is trivially inspectable (useful for debugging and for showing someone the receipt trail directly) and needs zero new dependencies. The interface is kept narrow specifically so a SQLite-backed implementation can swap in later without touching call sites, per the spec's requirement that Alkahest/GenLayer receipts slot into the same store without a rewrite.
**Alternative considered:** SQLite via `better-sqlite3` from the start — deferred until receipt volume or concurrent-write needs actually demand it.

## 2026-07-22 — `counsel/` modules never shell out directly

**Decision:** `src/counsel/*` (demand drafting, oracle-neutrality check, fulfillment review) take and return plain data only. All `child_process` calls live in `src/cli-wrapper/`.
**Why:** Keeps the reasoning modules unit-testable without mocking process execution, and keeps them portable if Mode C's execution layer ever changes (e.g. a future Alkahest CLI) without touching the drafting/review logic itself.
**Alternative considered:** Letting demand-drafting also decide when to call `nla escrow:create` — rejected to keep a hard boundary between "Counsel reasons" and "Counsel executes (with confirmation)."

## 2026-07-22 — Confirmation gate is a single choke point

**Decision:** `src/cli-wrapper/confirm.ts` is the only place that gates state-changing `nla` calls (`escrow:create`, `escrow:fulfill`, `escrow:arbitrate`, `escrow:collect`) behind explicit human confirmation. Read-only calls (`escrow:status`, `wallet:show`, `network`) bypass it.
**Why:** Spec constraint: "every state-changing blockchain action requires explicit human confirmation before it runs; no silent execution." Centralizing the gate in one function makes it structurally impossible for a new wrapper function to accidentally skip confirmation — it has to explicitly opt out by not calling it, which is visible in review.
**Alternative considered:** Confirmation logic inlined per-command — rejected as easy to forget on a new command.

## 2026-07-22 — Package choices: zod, tsx, vitest; no CLI-arg library yet

**Decision:** Runtime dependency: `zod` only (schema validation at module boundaries — Receipt shape, demand/oracle/fulfillment types). Dev dependencies: `typescript`, `tsx`, `vitest`, `@types/node`. No `commander`/`yargs`.
**Why:** Minimal surface for what Phases 1-3 actually need. `tsx` avoids a build step during development; `vitest` is a lightweight test runner. The Phase 7 demo script is a linear scripted run, not an interactive CLI, so an arg-parsing library isn't justified yet.
**Alternative considered:** Adding `commander` preemptively for the demo script — deferred until Phase 7 shows it's actually needed.

## 2026-07-22 — Project layout approved

**Decision:** `src/receipts/`, `src/counsel/`, `src/cli-wrapper/`, `src/demo/`, `test/`, `data/`, plus root `package.json`, `tsconfig.json`, `.gitignore`, `SKILL.md`, `DECISIONS.md`. Not initialized as a git repo yet.
**Why:** Matches the phase order in the build prompt (receipts before counsel/cli-wrapper since both depend on it) and keeps a hard separation between pure reasoning (`counsel/`) and side-effecting execution (`cli-wrapper/`).
**Alternative considered:** None materially different — this follows directly from the spec's module boundaries.
