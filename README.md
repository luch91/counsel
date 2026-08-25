# Counsel

Counsel is licensed under the [MIT License](./LICENSE).

Counsel supports buyers and sellers who use Arkhai Natural Language Agreement (NLA) escrows. It drafts precise demands. It checks the selected oracle for conflicts of interest. It reviews fulfillment text for manipulation. It records each escrow action in an append-only receipt log.

Counsel is not an autonomous wallet. It never receives private-key material, refuses mainnet, and requires explicit human confirmation before every state-changing operation.

## Counsel model

Counsel is a safety-focused agreement, evidence, escrow, and adjudication coordinator for agent-assisted transactions. Its workflow has seven stages:

1. **Intent:** The principal states a goal and selects the buyer or seller role.
2. **Demand:** Counsel drafts the deliverable, acceptance criteria, evidence requirements, deadline, and decision rule.
3. **Preflight:** Counsel checks oracle neutrality, reviews counterparty demands, and flags vague or manipulative fulfillment text.
4. **Escrow:** Counsel prepares NLA or Alkahest actions through confirmation-gated clients.
5. **Evidence:** Counsel binds the demand, fulfillment, evidence, escrow UID, and fulfillment UID into canonical supervision input.
6. **Adjudication:** GenLayer or a trusted oracle evaluates the fulfillment. Undetermined, mismatched, non-finalized, and cross-fulfillment results stop the flow.
7. **Settlement and record:** Counsel forwards only the verified decision, collects or rejects the escrow, verifies the balance change, and stores receipts.

Counsel is not a counterparty marketplace, identity or reputation registry, wallet custodian, autonomous payment agent, general negotiation protocol, or public court deployment.

## Current status

Counsel v1 supports the NLA-backed escrow lifecycle:

1. Draft an unambiguous demand and acceptance checklist.
2. Check the proposed oracle for self-dealing or unknown ownership.
3. Create the escrow through the NLA CLI.
4. Review and submit a commit-reveal fulfillment.
5. Arbitrate through NLA when available, or through the confirmation-gated Alkahest SDK bridge.
6. Collect only after a positive on-chain decision.

The full create, fulfill, arbitrate, and collect lifecycle is proven on a disposable local Anvil chain. The test asserts the recipient token-balance increase.

The NLA lifecycle is also proven on public Ethereum Sepolia with a separate testnet-only oracle wallet. The independent-oracle arbitration and collection transactions succeeded. The recipient balance increased by exactly one USDC. The same escrow was then completed from a finalized Bradbury GenLayer decision. The confirmation-gated arbitration and collection succeeded, and the recipient balance increased by exactly 1,000,000 USDC base units.

Counsel v1.1 supervision is complete. The supervision domain provides canonical SHA-256 input binding, finality checks, `observe` and `approval-gated` modes, and supervision receipt fields. The GenLayer Intelligent Contract uses public HTTPS evidence, independent validator execution, and immutable decisions. Direct-mode tests cover the contract. The TypeScript client submits evaluations behind a confirmation gate and reads finalized decisions through the GenLayer JSON-RPC interface. Hosted Studionet and public Bradbury deployment and finalized evaluation proofs are complete. Mainnet remains out of scope.

## Safety properties

- State-changing commands are rendered for review and require explicit confirmation.
- The active NLA network is checked before every mutation and must exactly match `anvil`, `sepolia`, or `base-sepolia`.
- ANSI terminal output and NLA's available-network menu cannot confuse the active-network check.
- Mainnet is outside the accepted network schema.
- Demand and fulfillment text are passed as argument arrays without a shell.
- The SDK arbitration bridge requires the escrow-encoded oracle to match the actual signer.
- The GenLayer supervisor binds evaluation writes to the deployer address. An unrelated caller cannot preempt the immutable first decision.
- Evidence references must use public HTTPS authorities without embedded credentials, explicit ports, or local addresses. Each reference is fetched by validators before it is admissible.
- Public SDK arbitration requires a verified absence of an existing decision. It can then start from the verified request block to meet RPC log-range limits.
- Fulfillment text is screened for prompt injection and missing evidence before submission.
- Receipts are append-only and stored under `data/receipts.json`.

## Project layout

- `src/counsel/`: Demand drafting, oracle-neutrality checks, and fulfillment-review logic. These modules do not cause external effects.
- `src/agent/`: The NLA Counsel orchestrator and the GenLayer arbitration bridge.
- `src/alkahest-wrapper/`: Confirmation-gated Alkahest CLI commands and AlkahestCounsel.
- `src/cli-wrapper/`: Typed NLA commands, active-network verification, confirmation gates, and safe process execution.
- `src/cli.ts`: Read-only standalone CLI entry point.
- `src/sdk-wrapper/`: Trusted-oracle arbitration bridge for the missing NLA 1.1.1 CLI command.
- `src/supervision/`: GenLayer decision schemas, canonical input hashing, finality checks, and mode rules.
- `src/genlayer/`: Confirmation-gated GenLayer evaluation submission and finalized-decision reader.
- `src/receipts/`: Validated append-only JSON receipts.
- `src/integration/`: Reproducible Anvil deployment and the full local smoke test.
- `src/demo/`: Safe offline demonstration. It does not access a wallet or blockchain.
- `contracts/`: GenLayer Intelligent Contract for supervised arbitration.
- `tests/direct/`: GenLayer direct-mode contract tests.
- `tests/integration/`: Opt-in local GenLayer deployment and finalized-state proof.

## Requirements

- Node.js 20 or newer
- Python 3.12
- Bun
- Foundry/Anvil for local-chain verification
- NLA CLI 1.1.1 or a compatible later release

## Packaging

Counsel is configured for three additive forms:

- Claude Code plugin: run `claude --plugin-dir .` from this repository. The `.claude-plugin/plugin.json` manifest and root `SKILL.md` provide the plugin metadata and skill instructions. Marketplace installation requires a separate marketplace submission.
- npm package: the compiled public API is exported from `dist/index.js`. The package is not published yet. Use `npm pack --dry-run` to inspect it before publishing.
- Standalone CLI: after `npm run build`, run `node dist/cli.js --help`, or use the `counsel` binary from an installed package. The CLI provides read-only demand drafting, oracle checks, and fulfillment review. Escrow mutations remain available only through the confirmation-gated typed clients.

CLI commands:

```text
counsel draft-demand --goal <text> [--criterion <text>] [--evidence <text>] [--deadline <text>]
counsel check-oracle --address <evm-address> [--buyer <evm-address>] [--seller <evm-address>] [--neutral <evm-address>]
counsel review-fulfillment --demand <text> --text <text> [--criterion <text>]
```

The package does not bundle an AI model. Model selection remains with Claude Code, GenLayer validator configuration, or an injected application integration.

## Web site

The static project site is in `site/`. It presents the seven-stage Counsel workflow, safety controls, and proof status without adding a runtime dependency to the package. The `Deploy Counsel site` GitHub Actions workflow publishes it to GitHub Pages on pushes to `main`.

To enable deployment, open the repository settings, choose **Pages**, set the source to **GitHub Actions**, and push to `main`. The published address will be shown in the workflow deployment summary.

Install project and CLI dependencies:

```powershell
npm install
npm install -g nla bun
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements-genlayer.txt
```

## Development

Run the complete offline verification:

```powershell
npm run check
```

This runs type checking, 67 TypeScript tests, 10 GenLayer direct-mode tests, the production build, and the non-mutating demo. Individual commands are also available:

```powershell
npm run typecheck
npm test
npm run test:genlayer
npm run build
npm run demo
```

Run the hosted Studionet approval proof as an explicit opt-in. Configure `studionet` in `gltest.config.yaml`, provide a test-only key in `.env`, and never use a public testnet for this test:

```powershell
$env:COUNSEL_GENLAYER_HOSTED = "1"
.venv\Scripts\python.exe -m pytest tests/integration/test_hosted_studionet.py -q -s --network studionet
Remove-Item Env:COUNSEL_GENLAYER_HOSTED
```
Run the live local GenLayer proof when GLSim or GenLayer Studio is running at `http://127.0.0.1:4000/api`:

```powershell
$env:COUNSEL_GENLAYER_INTEGRATION = "1"
.venv\Scripts\python.exe -m pytest tests/integration -q -s --leader-only
Remove-Item Env:COUNSEL_GENLAYER_INTEGRATION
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

### Public demo oracle checkpoint

The first public run used a fresh testnet-only principal wallet, a disposable ERC20Permit token, one smallest token unit, and the documented public demo oracle `0xc5c132B69f57dAAAb75d9ebA86cab504b272Ccbc`.

- [Disposable token deployment](https://sepolia.etherscan.io/tx/0x9103687ba81125d7bdfedb55600254c854d7d37237b0d481fb8cc40873c8c313)
- [Escrow creation](https://sepolia.etherscan.io/tx/0x32006a988a888146ef9b247ec877445829d754a6276a9b5ed8b8e76ab973ec29)
- Escrow UID: `0x759c6343435006b68f545da6339dbb5e46e58a0281c4282ce4a58d6255a523a2`
- [Fulfillment commitment](https://sepolia.etherscan.io/tx/0xe80d3ab215f335c0f61d90adb8815b02c585390e42f2f4a4d49f9458fd9960ee)
- [Fulfillment reveal](https://sepolia.etherscan.io/tx/0x916f76f845befd20189cdd24b1241c07886ad823fc6a756ec0583050edaa91db)
- [Bond reclamation](https://sepolia.etherscan.io/tx/0x2a9ba9030ab938790585137e2b37a2049e7b63541bbd93f2fed53f9efa4b700c)
- Fulfillment UID: `0xb6243399b031c826decf00d61caa4d1e1b7ce985fe170a0d7c41a1d0e7e9e9d3`
- [Arbitration request](https://sepolia.etherscan.io/tx/0x8f46a9a523f0548b060675839d1774681e93c564784eaf6e21215aae1f304e58)

Evidence receipt `7e4529f8-b6a6-49fc-84b1-20fc5e41945a` binds these transactions and UIDs locally with status `pending-public-oracle`.

### Independent oracle lifecycle

The second run reused only the disposable principal and token. It used a separate testnet-only oracle wallet with nonce zero before arbitration. This proves the public contract lifecycle and SDK bridge. It does not claim independent oracle neutrality.

- Oracle: `0xe7031507a4159D408489CecDb8c3cA678c9E78b1`
- [Escrow creation](https://sepolia.etherscan.io/tx/0x7ed9d94d4ba558484a015b76c67455dcffa03fabf8515420ee7680159b2e974e)
- Escrow UID: `0x3ee137a969aabb3c43e8f9e6074203978e442256010c0bfcd007490dd21b1a4b`
- [Fulfillment commitment](https://sepolia.etherscan.io/tx/0x8e03bce6ee6efccce3e96f2a2c6427218a30614568838e48461049e049a8d1fe)
- [Fulfillment reveal](https://sepolia.etherscan.io/tx/0x404071f18d3fc2c3ede6a8512d2956e6c2c5ca287f6dc77b0c1616d2500f7211)
- [Bond reclamation](https://sepolia.etherscan.io/tx/0xf8a9e8089314d98a077369ee100e93e9e28019591ba6175c5b12d3a320afddbc)
- Fulfillment UID: `0xea91bd89a9ab4fe060da4259f307b9fac3f5d2e7dd5417a7b496d3be78a1dd7e`
- [Arbitration request](https://sepolia.etherscan.io/tx/0xddbc6fdf5f4587993d7a1b9e11276e547840558c163cc429d8e792dc70b9b8f4)
- [Positive arbitration](https://sepolia.etherscan.io/tx/0xd0c9e80210f28c5a6912c734b101f0f1eb2e4d079a2b0efb6a2a82d816754169)
- [Collection](https://sepolia.etherscan.io/tx/0xb0cb3c3a10c3e2f83df5498fb071862bafece16f652d62ea099a978276679062)
- Recipient balance before collection: `999999999999999999999998`
- Recipient balance after collection: `999999999999999999999999`
- Verified balance increase: `1`


## Hosted Studionet proof

The GenLayer supervisor was deployed and evaluated on hosted Studionet only.

- Contract: `0x44Bc848535305569F64b19DbF9405c8f8A3C3D89`
- Evaluation transaction: `0x8f91a9efceac08c1d77c12b90b4bd54dfa7d1ffd661e2efed28d5107d3f593a5`
- Evidence: [GenLayer networks documentation](https://docs.genlayer.com/developers/networks)
- Final verdict: `approve`
- Reason: fetched evidence was official GenLayer documentation about GenLayer networks

A separate negative test with no evidence returned `undetermined`, as required. The direct GenLayer bridge maps `approve` to `true` and `reject` to `false`. It stops on `undetermined` and does not submit arbitration.
## Known upstream issues

The integration tests found these problems in NLA 1.1.1:

- The documented `escrow:arbitrate` command is absent from the published CLI, although `start-oracle` already uses the Alkahest TypeScript SDK arbitration listener.
- The bundled local deployer passes two constructor arguments to a five-argument CommitReveal ABI.
- The packaged Ethereum Sepolia manifest contains a Base Sepolia placeholder RPC.
- `escrow:status` requests EAS logs from block zero, which exceeds common public-RPC range limits.
- The SDK `pastUnarbitrated` mode bounds the request query but performs a second duplicate-decision query from the earliest block. Counsel uses a verified request block and the one-shot `past` mode for public RPC providers with range limits.
- The documented public demo oracle has not responded to the confirmed arbitration request above.
- `genlayer-test` 0.29.2 expects a universal artifact from the latest GenVM release, but current GenVM releases do not publish that asset. Direct tests pin the newest compatible universal release, GenVM `v0.2.16`.
- `genlayer-test` 0.29.2 cannot delete its open stdin temporary file on Windows. The direct-test fixture defers deletion until the test session restores stdin.
- The pinned GenLayer runtime can also hit a Windows temporary-file race in GLSim during Studio-mode contract deployment. Run the opt-in integration proof on Linux, in Docker Studio, or after the upstream runtime fix.

Reproduction details and public transaction evidence are tracked in [upstream issue #9](https://github.com/arkhai-io/natural-language-agreements/issues/9).

## Repository state

Counsel v1.0.0 is released. [PR #1](https://github.com/luch91/counsel/pull/1), [PR #2](https://github.com/luch91/counsel/pull/2), [PR #3](https://github.com/luch91/counsel/pull/3), and [PR #4](https://github.com/luch91/counsel/pull/4) are merged. The independent public lifecycle and collection balance delta are proven.

GenLayer supervision is in v1.1. The contract, direct tests, TypeScript client, hosted Studionet deployment, and finalized Bradbury approve proof are complete. Mainnet remains out of scope. Alkahest composable-arbiter command wrapping and Counsel integration are implemented against the installed `alkahest-cli` v0.1.0 command surface. The local Anvil create, fulfill, arbitrate, collect, and expired reclaim proof is complete with a disposable signer kept outside Counsel code.


### Combined local proof

This opt-in proof connects the NLA escrow to a local GenLayer supervisor. It requires Anvil on `127.0.0.1:8545`, GLSim or Studio on `127.0.0.1:4000/api`, and a disposable Anvil wallet selected in NLA. It does not use a public network.

```powershell
# Start Anvil and local GLSim or Studio first
nla switch anvil
nla wallet:set --private-key <disposable-anvil-private-key>
$env:COUNSEL_COMBINED_PROOF = "1"
npm run local:combined-proof
Remove-Item Env:COUNSEL_COMBINED_PROOF
nla wallet:clear
```

The script deploys the supervisor, drafts and creates an escrow, submits a fulfillment, packages the review through the Internet Court envelope and GenLayer transport, reads the finalized decision, sends the approved result through the arbitration bridge, collects the escrow, and checks the token balance delta. The proof must stop if GenLayer returns `undetermined`, Internet Court returns `escalate`, or the local model cannot return the required decision schema.

## GenLayer Bradbury proof

This proof is opt-in and uses Testnet Bradbury only. It requires a separate funded Bradbury wallet with testnet GEN. Do not reuse the Sepolia or NLA wallet.

```powershell
genlayer network set testnet-bradbury
$env:COUNSEL_GENLAYER_BRADBURY_PRIVATE_KEY = "<bradbury-testnet-private-key>"
$env:COUNSEL_GENLAYER_BRADBURY = "1"
.venv\Scripts\python.exe -m pytest tests/integration/test_bradbury_proof.py -q -s --network testnet_bradbury
Remove-Item Env:COUNSEL_GENLAYER_BRADBURY
Remove-Item Env:COUNSEL_GENLAYER_BRADBURY_PRIVATE_KEY
```

The test verifies the CLI network before deployment and fails if it is not Bradbury. It deploys the supervisor, evaluates the public GenLayer networks documentation, waits for finality, reads the decision, and requires `approve`. The shared Bradbury and Asimov faucet is documented at https://testnet-faucet.genlayer.foundation. The proof does not run as part of `npm run check`.

- Final supervisor contract: `0x3A3aD40eBD3AdcbFd79467b55C8e64304093FC4a`
- Finalized evaluation transaction: `0x5807edb7964e8bf9f5c356ec889a521e84760ab63f96a83bc031a6d7d726ed3b`
- Final verdict: `approve`
- Canonical input hash: `0x9acf3e0e44b7472853bfd40b05a90b3ab53a0b025a485f578dbb8496aa0a9d2e`

The public Bradbury proof is complete for the byte adapter path.

The public Sepolia escrow evidence above proves the NLA create, fulfill, independent-oracle arbitration, collection, and balance delta. The combined GenLayer to Sepolia proof is also complete for the same escrow. The finalized Bradbury decision was read as `approve`, then forwarded through a confirmation-gated arbitration request and arbitration transaction, followed by collection. The final recipient balance delta was 1,000,000 USDC base units.

### Combined Bradbury to Sepolia proof

- Bradbury supervisor: `0xa835AF23579a3dE4d638A532621c917917fBc9D1`
- Finalized Bradbury evaluation: `0x2ddbcc61fe4d5d02be8d2c8c8f9a91ed7dbc6a26ac7bcb94aab713a556c6dee7`
- Bradbury decision input hash: `0xdb3294b3c38d1d4bff0b1a1a8257fd2fce4d3f0c1f4a4bd03f5b3a2a0b9c5e7a`
- Bradbury verdict: `approve`
- Sepolia arbitration request: `0x8e63c12a45be03278e648682b794d1c5c347c652c21a2d8b3be68fd650c6c8a9`
- Sepolia arbitration: `0x50cc3c6c7371c52c14be959cfaac2901f4c9910c56941b2a87cda47ba4a81b39`
- Sepolia collection: `0x17f998a92ff0602ec490667846cab665fb02db366c410da005b87135c6f76600`
- Escrow UID: `0x0938b107e40dc17473dacadb3b046a566e41acca42e452bdf5d1796ade5923b7`
- Fulfillment UID: `0xb74e1a541a38732e2d0cfbe129c8783b80b75fb4df0cd60bcc2a3d25727e04d0`
- USDC balance: `19,000,000` to `20,000,000` base units
- Verified delta: `1,000,000` base units (1 USDC)

### Repeatable public Bradbury to Sepolia proof

The public proof can be run as one opt-in command after the Bradbury evaluation and Sepolia escrow and fulfillment already exist. It reads the finalized Bradbury decision, requests Sepolia arbitration, maps the approved decision through the confirmation-gated bridge, collects the escrow, and verifies the recipient token balance increase. It does not submit a new Bradbury evaluation or create a new escrow. Those inputs must be supplied explicitly so an old transaction cannot be used by accident.

Set these variables in the local process only:

```powershell
$env:COUNSEL_PUBLIC_BRADBURY_SEPOLIA_PROOF = "1"
$env:COUNSEL_ORACLE_PRIVATE_KEY = "<local disposable Sepolia oracle key>"
$env:COUNSEL_SEPOLIA_ORACLE_ADDRESS = "<oracle address>"
$env:COUNSEL_SEPOLIA_TOKEN_ADDRESS = "<Sepolia token address>"
$env:COUNSEL_SEPOLIA_ESCROW_UID = "<escrow UID>"
$env:COUNSEL_SEPOLIA_FULFILLMENT_UID = "<fulfillment UID>"
$env:COUNSEL_BRADBURY_TX_ID = "<finalized Bradbury transaction>"
$env:COUNSEL_BRADBURY_CONTRACT = "<Bradbury supervisor address>"
$env:COUNSEL_BRADBURY_RPC_URL = "<Bradbury JSON-RPC endpoint>"
$env:COUNSEL_PROOF_DEMAND = "<exact demand used by the Bradbury evaluation>"
$env:COUNSEL_PROOF_FULFILLMENT = "<exact fulfillment used by the Bradbury evaluation>"
$env:COUNSEL_PROOF_EVIDENCE_JSON = '["<evidence URL>"]'
npm run public:bradbury-sepolia-proof
```

The command requires explicit `YES` confirmation for the arbitration request, arbitration, and collection. It stops on any non-finalized or non-`approve` Bradbury decision, never treats `undetermined` as approval, and fails unless the final Sepolia token balance increases. It is not part of `npm run check` and must not be run with a mainnet endpoint or a production key.

The public proof scripts use `COUNSEL_ORACLE_PRIVATE_KEY` only from the local process environment. They never write the key to a receipt or source file. The request step must use the fulfillment UID, not the escrow UID. The public RPC range limit is handled by passing the confirmed request block to the arbitration script.

## Alkahest local proof

`alkahest-cli` is a development dependency. Its executable is `alkahest`. Counsel only targets `anvil` for this backend. It verifies command construction and confirmation gates in the default test suite.

The CLI requires a signer through `--private-key`, `--mnemonic`, or Ledger. Counsel does not read, store, or pass signing secrets. The verified local proof record is in `data/alkahest-anvil-proof.json` and uses only the disposable Anvil signer. It includes the stacked AllArbiter escrow, full-wrapper arbitration, collection balance delta, and expired escrow reclaim evidence.

Verified escrow UID: `0x34115ae9d034ffa9cf4cf347bc235eebc7f32220f14f79779bc04f2ced4ff516`. Verified fulfillment UID: `0xf49ed751805091934aa410e32052c8586a749a46d02b7bb1c6df20f3566c9380`. Collection transaction: `0x25d3d6f996db168dd1756c917a439b3eebd5d7fd4f5e59052d26cbbea72b805d`. Expired reclaim transaction: `0x9a2c152f3f0e5c1ea2ac9d7c2bfc3dff97d32b1f775a19dba5f1222e451d5b17`.

## Internet Court v1.2 adapter

Internet Court is an open coordination skill, not a native court RPC or SDK. Counsel uses an injected transport in `src/internet-court/` and does not assume an external endpoint. The adapter validates the official review input and decision shapes, requires confirmation before submission, records receipts, and maps `continue` to proceed, `warn` or `constrain` to review, `revoke` to stop, and `escalate` to review. Pending or malformed decisions are hard stops.

The implementation follows the official [Internet Court skill](https://github.com/internet-court/internet-court-skill), [GenLayer review adapter](https://raw.githubusercontent.com/internet-court/internet-court-skill/main/integrations/genlayer-intelligent-contracts/SKILL.md), and [ERC-7710 connector](https://raw.githubusercontent.com/internet-court/internet-court-skill/main/integrations/genlayer-erc7710-connector/SKILL.md). `GenLayerInternetCourtTransport` adapts the existing supervisor client through an injected input mapper. A concrete external transport, relayer, or revocation controller remains deployment-specific and is not included in this pass. See [issue #12](https://github.com/luch91/counsel/issues/12).

### Local manual relay proof

The repository includes a minimal EVM revocation controller for the manual relay mode described in [issue #18](https://github.com/internet-court/internet-court-skill/issues/18). It accepts only the configured relayer, rejects replayed decisions, rejects expired decisions, and supports `constrain`, `revoke`, and `pause` outcomes. This is a local proof adapter, not a public Internet Court deployment.

With Anvil running on `http://127.0.0.1:8545`, run:

```text
npm run compile:relay
$env:COUNSEL_RELAY_PROOF="1"
npm run local:relay-proof
```

The script asks for an explicit `YES` confirmation before deployment and relay. It uses disposable Anvil accounts only and reports the controller address, deployment transaction, relay transaction, and rejected replay and owner attempts. Do not use this proof with a public wallet or a production controller.

### Bradbury bridge path

The public Bradbury bridge path is proven with the official bridge boilerplate. The verified settings are RPC `https://rpc-bradbury.genlayer.com`, chain ID `4221`, and the `testnetBradbury` GenLayerJS chain.

The proof found and corrected three integration issues in the tested deployment path:

- Current GenLayerJS can return `get_message` as a plain object. The relay accepts both object and `Map` responses.
- A relay hash is marked as used only after a successful relay. A failed relay can be retried safely.
- The tested local Base receiver was corrected to dispatch a verified packet to its configured application target. In the upstream hub-and-spoke design, the EVM `BridgeReceiver` stores EVM-to-GenLayer messages for polling; the GenLayer receiver performs target dispatch. The destination application target is a `StringReceiver`, not the bridge receiver itself.

Evidence:

- Finalized Bradbury transaction: `0x47cecb398b89bfc59a9ca50003c061465e0fbb9171b06ae136f7fe684c94b579`
- Base BridgeReceiver with dispatch: `0x7a60ccAdBD46c926E7f76100168e6b5b60d4e681`
- Base StringReceiver target: `0xfbb46Aa0B70d3B0119726f7abc903188eE3A4001`
- Destination execution event: `0xec68a8a478c26fdba3479a7e8cdd0df7ddbf06c844e175d518b46d7068493877`
- `StringReceiver.getMessageCount()` returned `1`.

The relay and receiver changes are ready for an upstream pull request. The upstream merge is not claimed here.

### Verified combined proof

The combined local proof is complete. It used Anvil escrow UID `0x594acb9a7f211e0953107b5517b851b2b36d069385e4661c6012325c96ede349` and fulfillment UID `0x13b6de2b8a645fd435a9a2eeca7daf66d5ab82cc1ed3ce902cfc906ecab0b7ff`.

- GenLayer finalized evaluation: `0xd5d8b3207ac61682e88ed760b141a130db4fd1d9f07ebb66c9cea2b574b7f62e`
- Arbitration: `0x1e6d0e5bb8df404d1a8bb98818b18365c2be6b3be52b9e7cb71dee7f51ffbf5e`
- Collection: `0xe82d0c6c9fdc5b28b620dddc812736194a1f2dc5eecf2aaa695cd758051e8323`
- Anvil token balance delta: `1`

The finalized GenLayer verdict was `approve`. The proof used a disposable local signer outside Counsel code. Mainnet remains out of scope.
