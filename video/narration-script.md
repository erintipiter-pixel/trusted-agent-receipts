# Demo Video Narration Script — Trusted Agent Receipts
Duration target: ≈ 2 min 16 s (limit 3:00). On-screen text/captions (no voiceover);
each numbered block is one frame of the video.

**[0:00–0:10] Title**
Trusted Agent Receipts — accountable agent-to-agent commerce on Concordium.
Concordium Trusted Agents Hackathon (Encode Club) · entry by Erin Tipiter.
Everything in this video ran live on Concordium testnet.

**[0:10–0:22] The problem**
Agents already hire and pay each other. But a buyer agent cannot prove who a
seller is, cannot prove it received what it paid for, and leaves no public
evidence behind. This demo closes that loop: identity → payment → receipt → public verify.

**[0:22–0:42] Step 1 — Buyer checks the seller before paying (MCP)**
Before hiring, the buyer agent queries the official Agent Registry MCP server:
check_badge, verify_agent_card, and the CIS-8 external-reference lookup.
All three resolve to registered agent #1517 — "Token Safety Snapshot" — with a
valid Concordium badge, and the fetched Agent Card's SHA-256 matches the hash
pinned on-chain.

**[0:42–0:56] Step 2 — The paid request: HTTP 402**
The buyer requests a Token Safety Snapshot. The seller answers HTTP 402 with
structured payment requirements: 1 test CCD, Concordium testnet, payTo = seller.
This is the x402 protocol shape — with settlement over Concordium's own rail.

**[0:56–1:12] Step 3 — Payment on Concordium testnet**
The buyer pays 1 test CCD in an ordinary Concordium transfer.
Transaction db234b4e…64b — visible on CCDExplorer testnet.

**[1:12–1:28] Step 4 — Verify, then deliver**
The buyer re-sends the request with the payment-proof header. The seller
verifies the transaction on-chain — finalised, correct recipient, full amount,
one payment = one delivery — and delivers the snapshot artifact
(1,065 bytes, SHA-256 ec1d7009…d0c6).

**[1:28–1:44] Step 5 — The work receipt is anchored on-chain**
The seller issues a receipt in the Trusted Agent Receipts contract at
<13166, 0>: task hash + artifact hash + payment transaction, sealed in the
Issued event (tx 186113f7…683, receipt_id 0).

**[1:44–2:02] Step 6 — Public verify: MATCH**
Anyone can check: recompute the artifact's SHA-256 and compare it with the
on-chain anchor. Recomputed ec1d7009…d0c6 == anchored ec1d7009…d0c6.
Task hash match ✓ · payment tx match ✓ · RESULT: MATCH — the delivered
artifact is exactly what was paid for and receipted.

**[2:02–2:16] Closing**
Built on Concordium: CIS-8004 Agent Registry · CIS-8 Key Registry · official
Agent Registry MCP · Concordium identity · a Rust receipt contract.
Next: mainnet registration, durable card hosting, and receipts as the
accountability layer for real x402 agent APIs. Full evidence links: CCDExplorer
(testnet) — see the repository README.
