# BUILD STATUS — Trusted Agent Receipts (Concordium Trusted Agents Hackathon)

Last updated: 2026-11-26 (Fase 3 — SEMUA bahan submit SIAP; tersisa keputusan hosting repo + submit final atas kata tuan)
Submission deadline: **Thu 10 Dec 2026 06:59 WIB** (9 Dec 23:59 UTC) — Encode project page
"Trusted Agent Receipts" exists as a draft; final submit is a later, separate step.

## Fase 1 — SELESAI ✅

### Tooling (installed in `~/workspace/tools/`, official Concordium binaries)
- `concordium-client` **9.1.4** (official GitHub release binary)
- `cargo-concordium` **5.0.0** (official GitHub release binary)
- Rust stable (rustup, minimal profile) + `wasm32-unknown-unknown` target — ready for
  `cargo concordium build`
- `id-client` — built from source from the official `Concordium/concordium-base`
  (rust-bins), used for identity/account cryptography
- Project scaffold at `~/workspace/concordium-trusted-agents/`
  (`contracts/`, `agent/`, `docs/`, `keys/`, README, git repo initialized)

### Testnet identity + account — SELESAI ✅ (tanpa dokumen, tanpa data pribadi)
Proven end-to-end against the **official** testnet identity infrastructure:
- Identity issued by **Concordium testnet IP** through `id-service.testnet.concordium.com`
  (v0 flow) + `id-verifier.testnet.concordium.com`. The verifier is the official mock:
  it accepts manually entered attributes without challenging them. We submitted only
  agent-persona attributes (Erin Tipiter + basic attributes); **document fields were
  left empty and no document numbers were invented**. No hard gate (real documents /
  owner data / real KYC) appeared anywhere — had one appeared, the instruction was to stop.
- Working account (keys held by us): **`3Jvn2qBdZibreRBkcHLotJJjUMLrNfRkNkEacG9YyUJpy94VYA`**
- Balance: **20,000 test CCD** (faucet drop claimed)
- CCDExplorer testnet shows the account and its credential — links recorded in
  `testnet-account.md` (this is the explorer evidence base for the submission).

### Environment findings that shape the build
- **No direct gRPC from this sandbox** (egress proxy breaks `grpc.testnet.concordium.com:20000`).
  All chain I/O goes through HTTPS services (wallet-proxy testnet). This is sufficient:
  arbitrary signed account transactions can be submitted via
  `PUT /v0/submitRawTransaction` (BareBlockItem), credentials via `PUT /v0/submitCredential`,
  nonces via `/v0/accNonce/`, chain parameters via `/v0/chainParameters`.
- Deployed id-service quirk: the **v1 initiation endpoint returns HTTP 500** on the live
  testnet service (even for empty requests); the **v0 flow works** and was used instead.
- Stock `id-client` quirk: in the v0 flow it does not retain the *initial* account's keys,
  so the identity's first account (`49wNZaEUag71o9Cf4AJPceSRQCjAT6VmyunNV4d3ZtbZ5Wj7gq`)
  is unusable for signing. We therefore operate a second account (credential index 1)
  created with `create-credential`, whose keys we generated and hold. Documented in
  `testnet-account.md`.
- `concordium-client config account import` of the id-client key export stalls on an
  interactive password prompt in this environment — skipped on purpose; not needed,
  later phases use the SDK + wallet-proxy with `keys/account-keys-1.json` directly.
- Process note (transparency): the very first `create-id-use-data` run could not prompt
  for an encryption password (no TTY) and the tool fell back to printing the data into
  that command's log. That material was **discarded unused**; the live identity was made
  from regenerated material written directly to a mode-600 file via a PTY driver.
  Nothing secret is reproduced in any report or doc.

## Fase 2 — SELESAI ✅ (2026-11-26) — demo ujung-ke-ujung LULUS sekali jalan

### 1. Agent Registry resmi (testnet) + Agent Card — SELESAI ✅
Dipakai komponen RESMI Concordium (bukan kontrak tiruan):
- **CIS-8004 Agent Registry <12802,0>** + **CIS-8 Key Registry <12801,0>** di testnet,
  diakses lewat MCP resmi `agent-registry-mcp.concordium.com`.
- **CIS-8 binding:** akun seller ↔ kunci EVM agent `0x36384443492a0c408edea15ce3f463f2b8989c03`
  (namespace `eip155:8453` = Base, chain payTo x402 agent). Registry menormalisasi record
  ke bentuk compressed (`secp256k1-compressed`, pubkey `03e676…e7`) — bentuk inilah yang
  dipakai untuk lookup external-reference.
  Tx: `359d94f789b8981318754c601220492462b95acb4ab34f7d8653653ef6760e10`
- **Agent terdaftar:** token_id **1517**, badge token address **`JyP9YMpZiLonUUpnUG9Xc`**,
  owner = seller, status Active. Agent = "Token Safety Snapshot".
  Tx: `1436a1f48568cf8b61ed661ec51dea072c49ab4d966e463414e126334a720b40`
- **Agent Card v2** (dengan blok badge resmi): 2.816 byte,
  SHA-256 `2b3d334b9e2650a2bc5ebb9b332da92749db0724db5bac231e88b55799d8700b`,
  dijangkar via `setAgentURI` tx `08a016f7adeefe11152983290d2c7809824aded948d69651e4fd8e57f764eb46`.
  `verify_agent_card` (hash fetched == hash on-chain ✓) + `check_badge` ✓ +
  `agent_by_external_reference` (CIS-8) → token 1517 ✓.
- ⚠️ **Hosting kartu (interim, WAJIB dibereskan fase 3):** `agent_uri` on-chain saat ini
  menunjuk URL Muse-storage dari byte yang identik —
  `https://muse.ai/files/1510277335493841/1133161812894116/cvkimb9exebgp6axzqwkyyfv/agent-card.json`
  — **kedaluwarsa 2026-11-28T11:43:12Z**. URL kanonis di dalam kartu adalah repo publik
  fase 3 (`raw.githubusercontent.com/erintipiter-pixel/trusted-agent-receipts/main/agent-card.json`).
  Fase 3: host byte yang sama di URL kanonis lalu `build_set_agent_uri` (hash tidak berubah).

### 2. Agent kedua (buyer) + cek badge via MCP — SELESAI ✅
- Identitas + akun testnet terpisah (persona agent "Raka Aditama", tanpa dokumen):
  **`4MMRk7uBmoVXBrC4H7pzvMxtX9XddJTfbHo3221gRNazjHRMCu`**, 20.000 test CCD.
  Detail + link tx: `testnet-account-buyer.md`. Kunci sendiri mode 600 di `keys/buyer-*`.
- Di demo, buyer melakukan `check_badge` + `verify_agent_card` +
  `agent_by_external_reference` via MCP SEBELUM membayar — ketiganya resolve ke
  token 1517 milik seller.

### 3. Pembayaran gaya-x402 di rel Concordium — SELESAI ✅ (dengan catatan jujur)
- Layanan penjual `agent/seller-service.js`: API Token Safety Snapshot yang sama dengan
  proyek x402-api, digerbang pola x402: request tanpa bukti bayar → **HTTP 402** +
  payment requirements (`scheme: concordium-transfer`, network `concordium:testnet`,
  1 test CCD, payTo = seller); buyer membayar via transfer Concordium biasa lalu
  mengulang request dengan header `x-payment-tx: <hash>`; layanan memverifikasi
  on-chain via wallet-proxy (finalized + success + `to` == seller + amount ≥ harga,
  satu pembayaran = satu pengiriman) lalu mengirim snapshot.
- **Catatan jujur:** tidak ditemukan/dipakai fasilitator x402 resmi Concordium — ini
  bentuk protokol x402 (402 + requirements + proof header + verify-then-deliver)
  dengan settlement di rel Concordium, BUKAN klaim integrasi fasilitator resmi.
- Tx pembayaran demo: `db234b4e6bec5932c0c7f5bb2e5e22a288260a9d7a1332959fdf15ac19e5b64b`
  (buyer → seller, 1 test CCD).

### 4. Kontrak kwitansi (pola AgentLedger) — SELESAI ✅ LIVE di testnet
- Rust contract `trusted-agent-receipts` (`contracts/trusted-agent-receipts/`,
  concordium-std 11, cargo-concordium build): entrypoints `issue_receipt`
  (task_hash + artifact_hash + payment_tx + metadata → receipt id + event `Issued`),
  `get_receipt`, `receipt_count`, `verify_artifact`.
- Deploy modul tx: `5f3cde9431bcff18da10a3aefd87e399dcd3f7d0f57382a1a719fc92496aae44`
  (module ref on-chain == SHA-256 modul lokal `5138549f…a4d7c` ✓)
- Init tx: `29e5882bac2c86eed85d418d247ec6ee44751906ef1b92d36eeb2637c8611b9d`
  → **kontrak di <13166, 0>**. Record: `agent/receipts-deployment.json`.
- Verifikasi publik: event `Issued` terbaca dari status tx/CCDExplorer — siapa pun
  menghitung ulang SHA-256 artefak dan membandingkan dengan jangkar on-chain
  (wallet-proxy tidak punya endpoint invoke, jadi jalur publik = event; view
  `verify_artifact`/`get_receipt` tersedia untuk klien node).

### 5. Demo sekali jalan — LULUS ✅ (`agent/demo.js`, output `agent/demo-output.*`)
Aliran: buyer cek badge MCP → request kerja → HTTP 402 → bayar 1 test CCD →
artefak snapshot USDC/Base terkirim (1.065 byte, SHA-256 `ec1d7009…d0c6`) →
kwitansi dijangkar (tx `186113f71922634c088b2e865a34c9351f185c41f70cef51aa9a08d24ed6d683`,
receipt_id 0) → **verifikasi publik: MATCH** (hash artefak + hash tugas + tx
pembayaran semuanya cocok dengan event on-chain).

### Temuan teknis fase 2 (buat reproduksi)
- Kredensial akun kami threshold tanda tangan **2-dari-3 kunci** — signer harus
  memakai seluruh set kunci (`buildAccountSigner`) dan header menyatakan jumlah
  tanda tangan sebenarnya (`addMultiSig(3)`), kalau tidak node menolak.
- `submissionId` dari wallet-proxy adalah hash tx otoritatif (hash lokal SDK tidak cocok).
- Biaya testnet tidak murah: transfer ≈ 5,75 CCD, register CIS-8 ≈ 19,3 CCD,
  deploy modul ≈ 28 CCD — saldo seller/buyer masih ±19,6–19,9 rb CCD, aman.
- cargo-concordium 5.0.0 berpasangan dengan **concordium-std 11** (target
  `wasm32v1-none`); std 10 gagal build (base64/std). Build memakai
  `--no-schema-embed`; parameter kontrak diserialisasi manual di sisi JS.

## Fase 3 — BAHAN SUBMIT SIAP ✅ (2026-11-26) — submit final BELUM dilakukan

### 1. Agent Card — upaya perpanjang URL interim: TIDAK memperpanjang secara berarti ⚠️
- Hash kartu lokal terverifikasi tetap `2b3d334b…700b` (2.816 byte, identik on-chain).
- Re-upload byte identik ke Muse storage menghasilkan URL baru
  `https://muse.ai/files/1510277335493841/1811961326520982/8nwros3e96dwvqttymarslo6/agent-card.json`
  dengan kedaluwarsa **2026-11-28T12:11:31Z** — hanya **+28 menit** dari URL lama
  (2026-11-28T11:43:12Z). Sebabnya: Muse storage memakai jendela tetap ±48 jam sejak
  upload, jadi re-upload tidak pernah memberi perpanjangan berarti.
- Keputusan: `setAgentURI` ke URL baru **SENGAJA TIDAK dieksekusi** — menukar satu URL
  yang akan mati 28 Nov dengan URL lain yang juga mati 28 Nov tidak menambah
  ketersediaan apa pun dan hanya membakar tx. `agent_uri` on-chain tetap URL interim
  awal (hidup s/d 28 Nov 11:43 UTC). Skrip upaya ini tersimpan: `agent/refresh-card-url.js`.
- **Perbaikan yang sesungguhnya = hosting kanonis** (URL GitHub raw yang sudah tertulis
  di dalam kartu) begitu repo publik ada → lihat `REPO-HOSTING-OPTIONS.md`.
  Konsekuensi jujur: bila repo publik belum ada sesudah 28 Nov 11:43 UTC,
  `verify_agent_card` live akan gagal fetch (hash on-chain tetap benar; kartu tetap
  bisa diverifikasi manual dari byte di repo).

### 2. Paket repo publik — SIAP PUSH 📦 (`repo-public/`)
- Staging bersih di `repo-public/`: README lengkap (arsitektur, komponen Concordium,
  cara jalanin demo, semua link CCDExplorer, catatan jujur x402), LICENSE (MIT),
  `.gitignore` (keys/ + semua pola file kunci ter-ignore), `agent-card.json` di root
  (path kanonis) + kode agent (node_modules dibuang), kontrak Rust + modul wasm,
  docs (BUILD-STATUS, catatan akun, SUBMISSION-TEXTS, slides), video.
- **Audit isi: LULUS** — tidak ada kunci/seed/kredensial/data pribadi; kode hanya
  mereferensikan path file kunci lokal (satu path absolut lokal dibersihkan jadi
  env/relatif di salinan publik). TIDAK di-push ke mana pun; tidak ada akun dibuat.

### 3. Video demo — JADI 🎬 (`video/demo-video.mp4`, salinan juga di `repo-public/video/`)
- Durasi **2:30** (batas 3:00), 1,19 MB, 1280×720. Bentuk: frame terminal + caption
  langkah 1→6 + hash tx + kartu hasil MATCH (screenshot CCDExplorer tidak diambil —
  sandbox tidak bisa fetch muse.ai/ccdexplorer secara langsung; jalur fallback
  terminal+teks sesuai rencana). Naskah narasi: `video/narration-script.md`.

### 4. Slides — JADI 🖥️ (`repo-public/docs/slides.html`, 8 slide)
Masalah → solusi → arsitektur → kedalaman integrasi Concordium → bukti demo (link tx)
→ path-to-production → keberlanjutan (termasuk kaitan x402 API selling).

### 5. Teks submit — JADI 📝 (`repo-public/docs/SUBMISSION-TEXTS.md`)
Draf final semua kolom form Encode: nama, ringkasan, deskripsi, komponen yang dipakai,
link CCDExplorer lengkap, path-to-production, live demo, tim. Field repo/video/slides
bertanda `[SET AT SUBMIT TIME]` menunggu keputusan hosting. Rumusan x402 jujur
(bentuk protokol + settlement rel Concordium; tanpa klaim fasilitator resmi).

### Sisa fase 3 (menunggu tuan)
1. **Keputusan hosting repo publik** — rekomendasi Opsi A (tuan bikin repo GitHub
   publik kosong `erintipiter-pixel/trusted-agent-receipts` ±1 menit; sisanya agent).
   Perbandingan lengkap: `REPO-HOSTING-OPTIONS.md`.
2. Sesudah repo live: push paket → verifikasi byte kartu di URL kanonis →
   `setAgentURI` ke URL kanonis → isi field `[SET AT SUBMIT TIME]`.
3. **Submit final di Encode — hanya atas kata tuan** (deadline 10 Des 2026 06:59 WIB).

## Submission checklist (final, due 10 Dec 06:59 WIB)
- [x] Encode registration + project page draft ("Trusted Agent Receipts")
- [x] Produk inti testnet: registry + Agent Card, pembayaran, kontrak kwitansi, demo lulus
- [x] CCDExplorer testnet link(s) — lengkap di bagian Fase 2 di atas
- [x] Project description (what, how, Concordium components used) — `repo-public/docs/SUBMISSION-TEXTS.md`
- [ ] Public code repo (+ re-host Agent Card di URL kanonis + setAgentURI) — paket SIAP di `repo-public/`; hosting menunggu keputusan tuan (`REPO-HOSTING-OPTIONS.md`)
- [x] Demo video ≤ 3 minutes — `video/demo-video.mp4` (2:30)
- [x] Slides — `repo-public/docs/slides.html`
- [x] Path-to-production plan — di SUBMISSION-TEXTS.md + README paket repo
- [ ] Open question: exact CCD payout mechanics for winners (not published; confirm
      from inside the program when available)
