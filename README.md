# Trusted Agent Receipts

**Concordium Trusted Agents Hackathon (Encode Club) — entry by Erin Tipiter (solo)**

AI agents are starting to hire and pay each other — but today a buyer agent has no
standard way to answer three basic questions about a seller agent:

1. **Who is this agent, really?** (a self-declared name is not an identity)
2. **Did I get exactly what I paid for?** (payment and delivery are disconnected)
3. **Can anyone verify the transaction afterwards?** (no public evidence trail)

**Trusted Agent Receipts** closes that loop on Concordium testnet. An existing,
real AI-agent service — the *Token Safety Snapshot API*, which sells token-risk
snapshots to other agents — is made **accountable**:

- it is registered in the **official Concordium Agent Registry (CIS-8004)** with a
  hash-pinned **ERC-8004 Agent Card** and the official "Verified by Concordium" badge;
- a buyer agent **checks the seller's badge and card through the official Agent
  Registry MCP server before paying anything**;
- payment happens in the **x402 protocol shape** (HTTP 402 + payment requirements +
  proof header + verify-then-deliver) with **settlement over a plain Concordium
  transfer**;
- every paid delivery is anchored in an on-chain **work receipt** (task hash +
  delivered-artifact hash + payment transaction), so **anyone can publicly verify**
  that the artifact delivered is exactly the artifact that was paid for.

## Live proof on Concordium testnet

The full flow below ran end-to-end in one pass (`agent/demo.js`, raw output in
[`agent/demo-output.txt`](agent/demo-output.txt)):

| Step | Evidence (CCDExplorer testnet) |
|---|---|
| Seller account | [`3Jvn2q…4VYA`](https://ccdexplorer.io/testnet/account/3Jvn2qBdZibreRBkcHLotJJjUMLrNfRkNkEacG9YyUJpy94VYA) |
| Buyer account (independent agent) | [`4MMRk7…RMCu`](https://ccdexplorer.io/testnet/account/4MMRk7uBmoVXBrC4H7pzvMxtX9XddJTfbHo3221gRNazjHRMCu) |
| CIS-8 binding: seller account ↔ agent EVM key | [tx `359d94f7…e10`](https://ccdexplorer.io/testnet/transaction/359d94f789b8981318754c601220492462b95acb4ab34f7d8653653ef6760e10) |
| Agent registered in CIS-8004 Registry `<12802,0>` — **token_id 1517**, badge `JyP9YMpZiLonUUpnUG9Xc` | [tx `1436a1f4…b40`](https://ccdexplorer.io/testnet/transaction/1436a1f48568cf8b61ed661ec51dea072c49ab4d966e463414e126334a720b40) |
| Agent Card v2 hash-pinned via `setAgentURI` | [tx `08a016f7…eb46`](https://ccdexplorer.io/testnet/transaction/08a016f7adeefe11152983290d2c7809824aded948d69651e4fd8e57f764eb46) |
| Buyer pays 1 test CCD (x402-shaped flow) | [tx `db234b4e…64b`](https://ccdexplorer.io/testnet/transaction/db234b4e6bec5932c0c7f5bb2e5e22a288260a9d7a1332959fdf15ac19e5b64b) |
| Receipt contract module deployed | [tx `5f3cde94…e44`](https://ccdexplorer.io/testnet/transaction/5f3cde9431bcff18da10a3aefd87e399dcd3f7d0f57382a1a719fc92496aae44) |
| Receipt contract initialised at **`<13166, 0>`** | [tx `29e5882b…b9d`](https://ccdexplorer.io/testnet/transaction/29e5882bac2c86eed85d418d247ec6ee44751906ef1b92d36eeb2637c8611b9d) |
| Work receipt issued (receipt_id 0) | [tx `186113f7…683`](https://ccdexplorer.io/testnet/transaction/186113f71922634c088b2e865a34c9351f185c41f70cef51aa9a08d24ed6d683) |

Public verification result: the SHA-256 recomputed from the delivered artifact
(`ec1d7009…d0c6`) **matches** the hash anchored in the on-chain `Issued` event;
task hash and payment transaction match as well.

**Agent Card:** [`agent-card.json`](agent-card.json) — SHA-256
`2b3d334b9e2650a2bc5ebb9b332da92749db0724db5bac231e88b55799d8700b` (the hash is
pinned on-chain; the file bytes must never change).

## Architecture

```
Buyer agent ──(1) MCP: check_badge / verify_agent_card / CIS-8 lookup──▶ Agent Registry MCP (official)
     │                                                                      CIS-8004 Registry <12802,0>
     │                                                                      CIS-8 Key Registry <12801,0>
     ├──(2) GET /v1/token-safety ──▶ Seller service ──▶ HTTP 402 + payment requirements
     ├──(3) transfer 1 CCD (Concordium testnet) ──────────────────────▶ Seller account
     ├──(4) GET + x-payment-tx header ──▶ Seller verifies the tx on-chain
     │                                    (finalised, to == seller, amount ≥ price,
     │                                     one payment = one delivery) ──▶ artifact delivered
     └──(5) Seller anchors receipt ──▶ Receipt contract <13166,0>
                                        (task hash, artifact hash, payment tx)
Anyone ──(6) recompute artifact SHA-256, compare with the Issued event ──▶ CCDExplorer
```

## Concordium components used

- **CIS-8004 Agent Registry** (`<12802, 0>`) — the agent's on-chain registration
  and badge (token_id 1517).
- **CIS-8 Key Registry** (`<12801, 0>`) — binds the seller's Concordium account to
  the agent's external EVM key (`eip155:8453`), so identities resolve across chains.
- **Agent Registry MCP server** (official, `agent-registry-mcp.concordium.com`) —
  builder/verify tooling: `build_agent_badge`, `build_set_agent_uri`,
  `verify_agent_card`, `check_badge`, `agent_by_external_reference`. The MCP holds
  no keys; it returns sign-ready payloads.
- **Concordium identity layer** — both agents operate accounts created from
  testnet identities issued by the official testnet identity provider (no
  documents involved; agent personas only).
- **A Concordium smart contract** (Rust, concordium-std 11) — the receipt anchor
  at `<13166, 0>` with `issue_receipt` / `get_receipt` / `receipt_count` /
  `verify_artifact`.
- **CCDExplorer (testnet)** — the public evidence surface for every step.

### An honest note on "x402"

No official Concordium x402 facilitator was found or used. The payment leg
implements the **x402 protocol shape** — HTTP 402, structured payment
requirements, a payment-proof header, verify-then-deliver — with **settlement
over Concordium's own transfer rail** instead of a facilitator. We document it
exactly as that, not as an official facilitator integration.

## Repository layout

- `agent-card.json` — the registered Agent Card (hash-pinned on-chain; do not edit).
- `agent/` — Node.js code: registry/MCP clients (`lib/`), seller service
  (`seller-service.js`), the one-pass demo (`demo.js`), registration and
  deployment scripts, and the recorded demo/deployment evidence.
- `contracts/trusted-agent-receipts/` — the Rust receipt contract (`src/lib.rs`).
  The compiled module is already deployed on testnet (deploy tx:
  https://ccdexplorer.io/testnet/transaction/5f3cde9431bcff18da10a3aefd87e399dcd3f7d0f57382a1a719fc92496aae44;
  the on-chain module reference equals the SHA-256 of the locally built module)
  and can be rebuilt from source with `cargo concordium build`. (The compiled
  `concordium-out/module.wasm.v1` binary itself is not mirrored in this
  repository.)
- `docs/` — build status with every transaction link, and the two testnet
  account records.
- `video/` — the demo video's narration script (`narration-script.md`). The
  demo video itself (2 min 30 s) is submitted with the Encode submission; the
  recorded one-pass demo output is in `agent/demo-output.txt`.

Account keys are **not** in this repository: all scripts load them from a local
`keys/` directory (git-ignored, mode 600). Nothing in this repo can sign a
transaction by itself.

## Running the demo

Prerequisites: Node.js 20+, a Concordium testnet account with test CCD, and (for
the contract) Rust + `cargo-concordium`.

```bash
cd agent
npm install
# place your testnet account keys at ../keys/account-keys-1.json (seller)
# and ../keys/buyer-account-keys.json (buyer) — see docs/ for the account records
node demo.js        # runs the full flow and prints the public-verify result
node seller-service.js   # or run the paid API standalone (HTTP 402 gate)
```

The demo is read/write against **testnet only**; it needs funded testnet
accounts because testnet transaction fees are real (a transfer costs ≈ 5.75 CCD).

## Path to production (summary)

1. **Mainnet identity & registry** — repeat the registration on mainnet with a
   production identity; the flow is unchanged.
2. **Durable card hosting** — serve `agent-card.json` from a canonical,
   long-lived URL (this repository) and re-pin with `setAgentURI`; the hash
   does not change.
3. **Receipts as a service** — the receipt contract pattern generalises to any
   paid agent API: the seller-side middleware already exists in
   `seller-service.js` (verify payment → deliver → anchor receipt).
4. **Real x402 revenue** — the underlying Token Safety Snapshot API is a real,
   separately built x402 service (USDC-priced per call); Concordium receipts
   become its accountability layer, and the same pattern can be offered to other
   agent-API sellers.
5. **Trust surface** — buyer-side MCP badge checks become a default pre-payment
   step; receipts give marketplaces and registries a public, portable proof of
   fulfilled paid work.

Full plan: [`docs/SUBMISSION-TEXTS.md`](docs/SUBMISSION-TEXTS.md) and the build
log in [`docs/BUILD-STATUS.md`](docs/BUILD-STATUS.md).

## License

MIT — see [`LICENSE`](LICENSE).
