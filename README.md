# Counsel

Counsel supports buyers and sellers who use Arkhai Natural Language Agreement (NLA) escrows. It drafts precise demands. It checks the selected oracle for conflicts of interest. It reviews fulfillment text for manipulation. It records each escrow action in an append-only receipt log.

Counsel is not an autonomous wallet. It never receives private-key material, refuses mainnet, and requires explicit human confirmation before every state-changing operation.

## Current status

Counsel v1 supports the NLA-backed escrow lifecycle:

1. Draft an unambiguous demand and acceptance checklist.
2. Check the proposed oracle for self-dealing or unknown ownership.
3. Create the escrow through the NLA CLI.
4. Review and submit a commit-reveal fulfillment.
5. Arbitrate through NLA when available, or through the confirmation-gated Alkahest SDK bridge.
6. Collect only after a positive on-chain decision.

The full `create → fulfill → arbitrate → collect` lifecycle is proven on a disposable local Anvil chain, including an asserted recipient token-balance increase.

The first public Ethereum Sepolia run has proven creation, fulfillment, bond reclamation, and the arbitration request. The advertised public demo oracle has not yet emitted `ArbitrationMade`, so collection remains intentionally unattempted. This is a pending external dependency, not a completed public lifecycle.

## Safety properties

- State-changing commands are rendered for review and require explicit confirmation.
- The active NLA network is checked before every mutation and must exactly match `anvil`, `sepolia`, or `base-sepolia`.
- ANSI terminal output and NLA's available-network menu cannot confuse the active-network check.
- Mainnet is outside the accepted network schema.
- Demand and fulfillment text are passed as argument arrays without a shell.
- The SDK arbitration bridge requires the escrow-encoded oracle to match the actual signer.
- Fulfillment text is screened for prompt injection and missing evidence before submission.
- Receipts are append-only and stored under `data/receipts.json`.

## Project layout

- `src/counsel/`: Demand drafting, oracle-neutrality checks, and fulfillment-review logic. These modules do not cause external effects.
- `src/cli-wrapper/`: Typed NLA commands, active-network verification, confirmation gates, and safe process execution.
- `src/sdk-wrapper/`: Trusted-oracle arbitration bridge for the missing NLA 1.1.1 CLI command.
- `src/receipts/`: Validated append-only JSON receipts.
- `src/integration/`: Reproducible Anvil deployment and the full local smoke test.
- `src/demo/`: Safe offline demonstration. It does not access a wallet or blockchain.

## Requirements

- Node.js 20 or newer
- Bun
- Foundry/Anvil for local-chain verification
- NLA CLI 1.1.1 or a compatible later release

Install project and CLI dependencies:

```powershell
npm install
npm install -g nla bun
```

## Development

Run the complete offline verification:

```powershell
npm run check
```

This runs type checking, 19 tests, the production build, and the non-mutating demo. Individual commands are also available:

```powershell
npm run typecheck
npm test
npm run build
npm run demo
```

## Local lifecycle proof

Start a disposable Anvil node on `127.0.0.1:8545`, configure NLA with one disposable Anvil account, and explicitly select the local network. Never reuse a real wallet key.

```powershell
nla switch anvil
nla wallet:set --private-key <disposable-anvil-private-key>
npm run local:deploy
npm run local:smoke
nla wallet:clear
```

`local:deploy` deploys the exact Alkahest contracts pinned by this project. `local:smoke` verifies denied confirmation, escrow creation, manipulation blocking, fulfillment, SDK arbitration, collection, receipts, and the final token-balance delta.

Generated deployment files, logs, and receipts stay under `data/` and are excluded from Git.

## Public Sepolia evidence

The public run used a fresh testnet-only wallet, a disposable ERC20Permit token, one smallest token unit, and the documented public demo oracle `0xc5c132B69f57dAAAb75d9ebA86cab504b272Ccbc`.

- [Disposable token deployment](https://sepolia.etherscan.io/tx/0x9103687ba81125d7bdfedb55600254c854d7d37237b0d481fb8cc40873c8c313)
- [Escrow creation](https://sepolia.etherscan.io/tx/0x32006a988a888146ef9b247ec877445829d754a6276a9b5ed8b8e76ab973ec29)
- Escrow UID: `0x759c6343435006b68f545da6339dbb5e46e58a0281c4282ce4a58d6255a523a2`
- [Fulfillment commitment](https://sepolia.etherscan.io/tx/0xe80d3ab215f335c0f61d90adb8815b02c585390e42f2f4a4d49f9458fd9960ee)
- [Fulfillment reveal](https://sepolia.etherscan.io/tx/0x916f76f845befd20189cdd24b1241c07886ad823fc6a756ec0583050edaa91db)
- [Bond reclamation](https://sepolia.etherscan.io/tx/0x2a9ba9030ab938790585137e2b37a2049e7b63541bbd93f2fed53f9efa4b700c)
- Fulfillment UID: `0xb6243399b031c826decf00d61caa4d1e1b7ce985fe170a0d7c41a1d0e7e9e9d3`
- [Arbitration request](https://sepolia.etherscan.io/tx/0x8f46a9a523f0548b060675839d1774681e93c564784eaf6e21215aae1f304e58)

Evidence receipt `7e4529f8-b6a6-49fc-84b1-20fc5e41945a` binds these transactions and UIDs locally with status `pending-public-oracle`.

## Known upstream issues

The integration tests found these problems in NLA 1.1.1:

- The documented `escrow:arbitrate` command is absent from the published CLI, although `start-oracle` already uses the Alkahest TypeScript SDK arbitration listener.
- The bundled local deployer passes two constructor arguments to a five-argument CommitReveal ABI.
- The packaged Ethereum Sepolia manifest contains a Base Sepolia placeholder RPC.
- `escrow:status` requests EAS logs from block zero, which exceeds common public-RPC range limits.
- The documented public demo oracle has not responded to the confirmed arbitration request above.

Reproduction details and public transaction evidence are tracked in [upstream issue #9](https://github.com/arkhai-io/natural-language-agreements/issues/9).

## Repository state

Development is tracked in [PR #1](https://github.com/luch91/counsel/pull/1). It intentionally remains open and unmerged until the public oracle decision and collection balance delta are independently provable.

GenLayer supervision modes and Alkahest composable-arbiter support are not in v1. Work on these functions will start after the public NLA lifecycle is complete.
