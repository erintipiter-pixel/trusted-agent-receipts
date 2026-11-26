// DEMO — Trusted Agent Receipts, full flow on Concordium testnet.
//
//   1. Buyer agent verifies the seller agent BEFORE hiring it:
//      official Agent Registry MCP -> check_badge, verify_agent_card, and
//      resolution of the seller by its CIS-8 external reference (EVM key).
//   2. Buyer requests work (Token Safety Snapshot) from the seller service
//      and receives an x402-style HTTP 402 with Concordium payment terms.
//   3. Buyer pays 1 test CCD to the seller on Concordium testnet.
//   4. Buyer presents the payment tx hash; the seller verifies it on-chain
//      and delivers the snapshot (the work artifact).
//   5. Seller anchors a work receipt on-chain (trusted-agent-receipts
//      contract <13166,0>) binding task hash + artifact hash + payment tx.
//   6. PUBLIC VERIFY: anyone recomputes SHA-256(artifact) and compares it
//      with the artifact hash in the on-chain Issued event (CCDExplorer).
//
// Output is saved to demo-output.json / demo-output.txt (phase-3 video
// material). All steps are real testnet transactions.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const ccd = require('./lib/ccd.js');
const { callTool } = require('./lib/mcp.js');
const sdk = ccd.sdk;

const DIR = __dirname;
const SELLER_KEYS = path.join(DIR, '..', 'keys', 'account-keys-1.json');
const BUYER_KEYS = path.join(DIR, '..', 'keys', 'buyer-account-keys.json');
const PORT = 4021;
const BASE = `http://127.0.0.1:${PORT}`;
const TOKEN_ID = 1517;
const BADGE = 'JyP9YMpZiLonUUpnUG9Xc';
const CIS8_KEY_HEX = '03e676402b7da71ac0cce6bc97bc1ad3a53ad39cfd3d7a17cb32e97ff99e9133e7';
const RECEIPTS = { index: 13166, subindex: 0 };
const CHAIN = 'base';
const TOKEN = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'; // USDC on Base

const lines = [];
function log(...a) { const s = a.join(' '); lines.push(s); console.log(s); }
const sha256hex = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function collectEventHexes(node, out = []) {
  if (typeof node === 'string') {
    if (/^[0-9a-f]{200,}$/.test(node)) out.push(node);
  } else if (Array.isArray(node)) node.forEach((n) => collectEventHexes(n, out));
  else if (node && typeof node === 'object') Object.values(node).forEach((n) => collectEventHexes(n, out));
  return out;
}

async function main() {
  const out = { demo: 'trusted-agent-receipts', network: 'concordium:testnet', started_at: new Date().toISOString(), steps: {} };
  const seller = ccd.loadAccount(SELLER_KEYS);
  const buyer = ccd.loadAccount(BUYER_KEYS);
  log('=== TRUSTED AGENT RECEIPTS — TESTNET DEMO ===');
  log('seller (agent)  :', seller.address);
  log('buyer  (agent)  :', buyer.address);

  // ---- Step 1: buyer verifies the seller's badge via the official MCP ----
  log('\n[1] Buyer checks the seller in the official Agent Registry (MCP) before hiring');
  const badge = await callTool('check_badge', { network: 'testnet', id: BADGE });
  log('    check_badge:', JSON.stringify(badge).slice(0, 300));
  const card = await callTool('verify_agent_card', { network: 'testnet', token_id: TOKEN_ID });
  log('    verify_agent_card:', JSON.stringify(card).slice(0, 300));
  const byRef = await callTool('agent_by_external_reference', {
    network: 'testnet',
    external_reference: {
      kind: 'Cis8',
      contract_address: { index: 12801, subindex: 0 },
      key: { namespace: 'eip155:8453', key_type: 'secp256k1-compressed', public_key_hex: CIS8_KEY_HEX },
    },
  });
  log('    agent_by_external_reference (CIS-8 -> EVM key):', JSON.stringify(byRef).slice(0, 300));
  const badgeStr = JSON.stringify(badge) + JSON.stringify(card) + JSON.stringify(byRef);
  if (!badgeStr.includes('1517')) throw new Error('badge checks did not resolve to agent token 1517');
  out.steps.badge_check = { badge: BADGE, token_id: TOKEN_ID, resolved: true };
  log('    -> seller is registered agent #1517 with a valid badge. Buyer proceeds.');

  // ---- Start the seller service ----
  const svc = spawn('node', [path.join(DIR, 'seller-service.js')], { env: { ...process.env, SELLER_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
  svc.stderr.on('data', (d) => process.stderr.write('[seller] ' + d));
  try {
    for (let i = 0; i < 30; i++) {
      try { const h = await (await fetch(BASE + '/health')).json(); if (h.ok) break; } catch { await sleep(1000); }
      if (i === 29) throw new Error('seller service did not come up');
    }

    // ---- Step 2: request work, get 402 ----
    log('\n[2] Buyer requests a Token Safety Snapshot (USDC on Base)');
    const taskDesc = `token-safety-snapshot|chain=${CHAIN}|address=${TOKEN}`;
    const taskHash = sha256hex(Buffer.from(taskDesc, 'utf8'));
    const r1 = await fetch(`${BASE}/v1/token-safety?chain=${CHAIN}&address=${TOKEN}`);
    const body402 = await r1.json();
    log('    HTTP', r1.status, JSON.stringify(body402).slice(0, 260));
    if (r1.status !== 402) throw new Error('expected HTTP 402');
    const terms = body402.accepts[0];
    if (terms.payTo !== seller.address) throw new Error('payTo mismatch');
    out.steps.payment_terms = terms;

    // ---- Step 3: buyer pays on Concordium ----
    log('\n[3] Buyer pays', terms.amountCcd, 'test CCD on Concordium testnet');
    const payTx = sdk.Transaction.transfer({
      amount: sdk.CcdAmount.fromMicroCcd(BigInt(terms.amountMicroCcd)),
      toAddress: sdk.AccountAddress.fromBase58(terms.payTo),
    });
    const pay = await ccd.sendAndWait(payTx, buyer);
    log('    payment tx:', pay.txHash);
    log('    explorer  :', pay.explorer);
    out.steps.payment = { tx: pay.txHash, explorer: pay.explorer, amount_micro_ccd: terms.amountMicroCcd, from: buyer.address, to: terms.payTo };

    // ---- Step 4: present proof, receive the artifact ----
    log('\n[4] Buyer presents the payment proof; seller verifies on-chain and delivers');
    const r2 = await fetch(`${BASE}/v1/token-safety?chain=${CHAIN}&address=${TOKEN}`, {
      headers: { 'x-payment-tx': pay.txHash, 'x-buyer-account': buyer.address },
    });
    const artifactText = await r2.text();
    log('    HTTP', r2.status, 'artifact bytes:', artifactText.length);
    if (r2.status !== 200) throw new Error('delivery failed: ' + artifactText.slice(0, 200));
    const artifactPath = path.join(DIR, 'demo-artifact.json');
    fs.writeFileSync(artifactPath, artifactText);
    const artifactHash = sha256hex(Buffer.from(artifactText, 'utf8'));
    log('    artifact saved:', artifactPath);
    log('    artifact SHA-256:', artifactHash);
    out.steps.artifact = { file: artifactPath, sha256: artifactHash, task: taskDesc, task_sha256: taskHash };

    // ---- Step 5: seller anchors the receipt ----
    log('\n[5] Seller anchors the work receipt on-chain (contract <13166,0>)');
    const metadata = 'trusted-agent-receipts demo | agent token 1517 | badge ' + BADGE;
    const metaBytes = Buffer.from(metadata, 'utf8');
    const lenBuf = Buffer.alloc(4); lenBuf.writeUInt32LE(metaBytes.length, 0);
    const param = Buffer.concat([
      Buffer.from(taskHash, 'hex'),
      Buffer.from(artifactHash, 'hex'),
      Buffer.from(pay.txHash, 'hex'),
      lenBuf, metaBytes,
    ]);
    const updTx = sdk.Transaction.updateContract({
      amount: sdk.CcdAmount.fromMicroCcd(0n),
      address: sdk.ContractAddress.create(BigInt(RECEIPTS.index), BigInt(RECEIPTS.subindex)),
      receiveName: sdk.ReceiveName.fromString('trusted-agent-receipts.issue_receipt'),
      message: sdk.Parameter.fromHexString(param.toString('hex')),
    }, sdk.Energy.create(30000));
    const rec = await ccd.sendAndWait(updTx, seller, { minEnergy: 40000 });
    log('    receipt tx:', rec.txHash);
    log('    explorer  :', rec.explorer, '| outcome:', rec.status.outcome);
    if (rec.status.outcome !== 'success') throw new Error('receipt issuance failed');
    fs.writeFileSync(path.join(DIR, 'receipt-issue-status.json'), JSON.stringify(rec.status, null, 1));

    // Decode the Issued event: [variant u8][receipt_id u64 LE][issuer 32]
    // [task_hash 32][artifact_hash 32][payment_tx 32] = 137 bytes.
    let issued = null;
    for (const hex of collectEventHexes(rec.status)) {
      const b = Buffer.from(hex, 'hex');
      if (b.length === 137 && b[0] === 0) {
        issued = {
          receipt_id: Number(b.readBigUInt64LE(1)),
          task_hash: b.subarray(41, 73).toString('hex'),
          artifact_hash: b.subarray(73, 105).toString('hex'),
          payment_tx: b.subarray(105, 137).toString('hex'),
        };
        break;
      }
    }
    if (!issued) throw new Error('Issued event not found in receipt tx');
    log('    on-chain Issued event: receipt_id', issued.receipt_id);
    out.steps.receipt = { tx: rec.txHash, explorer: rec.explorer, contract: RECEIPTS, event: issued };

    // ---- Step 6: public verification ----
    log('\n[6] PUBLIC VERIFY — recompute the artifact hash, compare with the on-chain anchor');
    const recomputed = sha256hex(fs.readFileSync(artifactPath));
    const match = recomputed === issued.artifact_hash && issued.task_hash === taskHash && issued.payment_tx === pay.txHash;
    log('    recomputed artifact SHA-256:', recomputed);
    log('    on-chain anchored hash     :', issued.artifact_hash);
    log('    task hash match:', issued.task_hash === taskHash, '| payment tx match:', issued.payment_tx === pay.txHash);
    log(match ? '    RESULT: MATCH ✓ — the delivered artifact is exactly what was paid for and receipted.' : '    RESULT: MISMATCH ✗');
    out.steps.public_verify = { recomputed, anchored: issued.artifact_hash, match };
    if (!match) throw new Error('public verification failed');

    out.finished_at = new Date().toISOString();
    out.result = 'SUCCESS';
    fs.writeFileSync(path.join(DIR, 'demo-output.json'), JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(DIR, 'demo-output.txt'), lines.join('\n') + '\n');
    log('\nDemo output saved to demo-output.json / demo-output.txt');
  } finally {
    svc.kill('SIGTERM');
  }
}

main().catch((e) => { console.error('DEMO FAILED:', e.message); process.exit(1); });
