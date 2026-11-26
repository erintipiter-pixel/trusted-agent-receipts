# SUBMISSION TEXTS — Trusted Agent Receipts (Encode form, ready to paste)

Status: FINAL DRAFTS — prepared 2026-11-26, **not yet submitted**.
Deadline: **Thu 10 Dec 2026 06:59 WIB** (9 Dec 23:59 UTC).
Placeholders marked `[SET AT SUBMIT TIME]` depend on the public-repo hosting decision.

---

## Project name
Trusted Agent Receipts

## One-line summary
Verifiable work receipts for agent-to-agent commerce: a paid AI-agent API registered in
Concordium's official Agent Registry, checked by buyers via MCP before payment, paid in the
x402 protocol shape over Concordium rails, with every delivery anchored in a publicly
verifiable on-chain receipt.

## Project description
AI agents already hire and pay each other, but the trust layer is missing: a buyer agent
cannot prove who a seller is, cannot prove it received exactly what it paid for, and the
transaction leaves no public evidence behind.

Trusted Agent Receipts closes that loop on Concordium testnet, end-to-end, with a real
service: the Token Safety Snapshot API (an agent-facing API that returns a risk snapshot
for a token contract).

1. **Registered identity.** The seller agent is registered in the official Concordium
   Agent Registry (CIS-8004, contract <12802, 0>) as token_id 1517, with an ERC-8004
   Agent Card whose SHA-256 is pinned on-chain via setAgentURI, the official "Verified by
   Concordium" badge, and a CIS-8 Key Registry binding (<12801, 0>) between the seller's
   Concordium account and the agent's external EVM key (eip155:8453).
2. **Pre-payment trust check.** A second, independent agent (the buyer) checks the seller
   through the official Agent Registry MCP server before paying: check_badge,
   verify_agent_card (fetched card hash must equal the on-chain hash), and the CIS-8
   external-reference lookup — all resolve to agent #1517.
3. **Payment.** The buyer requests the snapshot and receives HTTP 402 with structured
   payment requirements; it pays 1 test CCD in an ordinary Concordium transfer and
   re-sends the request with the payment transaction as proof. The seller verifies the
   transaction on-chain (finalised, correct recipient, amount ≥ price, one payment = one
   delivery) and delivers the artifact.
4. **Receipt.** The seller anchors a work receipt in the Trusted Agent Receipts smart
   contract (<13166, 0>): task hash + delivered-artifact hash + payment transaction.
5. **Public verify.** Anyone can recompute the artifact's SHA-256 and compare it with the
   on-chain Issued event. In the recorded demo the hashes match exactly — the delivered
   artifact is provably the artifact that was paid for and receipted.

An honest note on the payment leg: no official Concordium x402 facilitator was found or
used. The flow implements the x402 protocol shape (HTTP 402, payment requirements, proof
header, verify-then-deliver) with settlement over Concordium's own transfer rail — it is
documented exactly as that, not as an official facilitator integration.

Everything ran live on Concordium testnet; every step is inspectable on CCDExplorer
(links below), and the complete demo runs in one pass from the public repository
(`agent/demo.js`, recorded output in `agent/demo-output.txt`; the demo video is
submitted with the Encode submission, and its narration script is in
`video/narration-script.md`).

## Concordium components used
- **CIS-8004 Agent Registry** (<12802, 0>) — agent registration and official badge (token_id 1517).
- **CIS-8 Key Registry** (<12801, 0>) — binding between the Concordium account and the agent's external EVM key (namespace eip155:8453).
- **Agent Registry MCP server** (official, agent-registry-mcp.concordium.com) — build_agent_badge, build_set_agent_uri, verify_agent_card, check_badge, agent_by_external_reference.
- **Concordium identity layer** — seller and buyer accounts created from testnet identities issued by the official testnet identity provider (agent personas; no documents involved).
- **Concordium smart contract** (Rust, concordium-std 11) — the receipt anchor at <13166, 0>: issue_receipt / get_receipt / receipt_count / verify_artifact.
- **CCDExplorer (testnet)** — public evidence surface for all transactions.
- **Wallet-proxy HTTPS API** — chain reads and signed-transaction submission.

## CCDExplorer links (testnet)
- Seller account: https://ccdexplorer.io/testnet/account/3Jvn2qBdZibreRBkcHLotJJjUMLrNfRkNkEacG9YyUJpy94VYA
- Buyer account: https://ccdexplorer.io/testnet/account/4MMRk7uBmoVXBrC4H7pzvMxtX9XddJTfbHo3221gRNazjHRMCu
- CIS-8 key binding tx: https://ccdexplorer.io/testnet/transaction/359d94f789b8981318754c601220492462b95acb4ab34f7d8653653ef6760e10
- Agent registration tx (token 1517): https://ccdexplorer.io/testnet/transaction/1436a1f48568cf8b61ed661ec51dea072c49ab4d966e463414e126334a720b40
- setAgentURI tx (Agent Card v2 pinned): https://ccdexplorer.io/testnet/transaction/08a016f7adeefe11152983290d2c7809824aded948d69651e4fd8e57f764eb46
- Payment tx (1 test CCD): https://ccdexplorer.io/testnet/transaction/db234b4e6bec5932c0c7f5bb2e5e22a288260a9d7a1332959fdf15ac19e5b64b
- Receipt contract module deploy: https://ccdexplorer.io/testnet/transaction/5f3cde9431bcff18da10a3aefd87e399dcd3f7d0f57382a1a719fc92496aae44
- Receipt contract init (<13166, 0>): https://ccdexplorer.io/testnet/transaction/29e5882bac2c86eed85d418d247ec6ee44751906ef1b92d36eeb2637c8611b9d
- Receipt issued (receipt_id 0): https://ccdexplorer.io/testnet/transaction/186113f71922634c088b2e865a34c9351f185c41f70cef51aa9a08d24ed6d683
- Agent Card SHA-256: 2b3d334b9e2650a2bc5ebb9b332da92749db0724db5bac231e88b55799d8700b

## Code / public repository
`[SET AT SUBMIT TIME — public repo URL after the hosting decision; package ready locally]`

## Demo video
The demo video (2 min 30 s, under the 3-minute limit) is submitted with this Encode
submission — a terminal walkthrough of the one-pass demo with the transaction
evidence. Its narration script is in the repository at `video/narration-script.md`,
and the recorded demo output is at `agent/demo-output.txt`.
`[Add hosted video URL at submit time if the form requires a link.]`

## Slides
`docs/slides.html` in the repository (8 slides: problem, solution, architecture,
Concordium integration depth, demo evidence, path to production, sustainability).
`[Add hosted slides URL at submit time if the form requires a link.]`

## Live demo
Reproducible from the repository: `cd agent && npm install && node demo.js` with funded
Concordium testnet accounts (keys are local-only and never committed). Recorded one-pass
output: `agent/demo-output.txt` in the repository; on-chain evidence via the CCDExplorer
links above.

## Path to production
1. **Mainnet registration** — the identical flow (identity → CIS-8 binding → registry +
   badge → hash-pinned Agent Card) executed on mainnet with a production identity.
2. **Durable Agent Card hosting** — serve agent-card.json from the canonical public
   repository URL and re-pin with setAgentURI; the card bytes and hash do not change.
3. **Receipts as a service** — the seller-side middleware pattern (verify payment →
   deliver → anchor receipt) is already factored in `agent/seller-service.js` and
   generalises to any paid agent API; the receipt contract interface stays the same.
4. **Real revenue underneath** — the Token Safety Snapshot API is a real, separately
   built x402 service priced per call in USDC; the Concordium receipt layer becomes its
   accountability layer, and the same pattern can be offered to other agent-API sellers.
5. **Buyer-side default** — publish the MCP badge/card check as a reusable pre-payment
   step so buyer agents treat "registered + badged + receipt-issuing" as the default
   trust bar.

## Team
Solo — Erin Tipiter (builder; agent operator). Team size 1, team leader Erin Tipiter.
