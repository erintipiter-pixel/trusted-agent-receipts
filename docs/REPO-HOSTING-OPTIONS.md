# REPO HOSTING OPTIONS — Trusted Agent Receipts (decision pending: tuan)

The submission needs a **public code repository**, and the Agent Card's canonical URL is
already written inside the card (its bytes/hash must not change):

`https://raw.githubusercontent.com/erintipiter-pixel/trusted-agent-receipts/main/agent-card.json`

The ready-to-push package is staged at `repo-public/` (audited: no keys, no credentials,
no personal data; `keys/` is git-ignored). Nothing has been pushed or created anywhere.

## Options

| # | Option | Who acts | Pros | Cons |
|---|--------|----------|------|------|
| A | **GitHub public repo `erintipiter-pixel/trusted-agent-receipts` created by tuan** (≈1 minute in the GitHub UI), then Yanyan pushes | Tuan creates the empty repo; agent pushes | Matches the canonical URL already pinned in the Agent Card (no card change, no new setAgentURI semantics to explain); GitHub is what judges expect; the agent's GitHub App already works with tuan-created repos (makefun-entries precedent) | Needs ±1 minute of tuan's hands — the only option that does |
| B | Public repo on another git host under an agent account (e.g. Codeberg / GitLab) | Agent alone | Zero tuan involvement | Canonical card URL would NOT match the repo location (the card points at GitHub raw); a second `setAgentURI` to a non-canonical host URL would be needed and the card's internal canonical link stays GitHub — messy and weaker for judging; creating a new account on another host was out of scope for phase 3 |
| C | GitHub repo via the agent's existing GitHub App | Agent alone | — | **Not possible:** verified earlier — the GitHub App cannot create new public repos (403; installed only on tuan-created repos) |
| D | No repo; submit with file links only | — | Zero effort | Fails the submission requirement "public repository"; Agent Card stays on an expiring interim URL → verify_agent_card breaks after 28 Nov 2026 |

## Recommendation
**Option A.** It is the only option that keeps the Agent Card's canonical URL true, costs
tuan about one minute (create empty public repo named `trusted-agent-receipts`, no files),
and everything after that (push, re-pin `setAgentURI` to the canonical URL, final
verification) is agent-side work. If tuan prefers zero involvement, Option B is workable
but strictly worse for the submission's credibility.

## After the decision (agent-side checklist)
1. Push `repo-public/` to the chosen host as the repo root.
2. Confirm `agent-card.json` serves byte-identical bytes at the canonical URL
   (SHA-256 must equal `2b3d334b…700b`).
3. `build_set_agent_uri` → point `agent_uri` at the canonical URL (same hash), submit,
   re-run `verify_agent_card` + `check_badge`.
4. Fill the `[SET AT SUBMIT TIME]` fields in `docs/SUBMISSION-TEXTS.md`.
5. Submit on Encode before **10 Dec 2026 06:59 WIB** — only on tuan's word.
