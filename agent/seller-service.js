// Seller service: "Token Safety Snapshot" API gated by an x402-style
// payment flow settled on Concordium testnet.
//
// Flow (HTTP 402, x402-shaped):
//   1. GET /v1/token-safety?chain=base&address=0x...
//      -> 402 { accepts: [{ scheme: "concordium-transfer",
//                           network: "concordium:testnet",
//                           amountMicroCcd: "1000000", payTo: <seller>, ... }] }
//   2. Buyer pays 1 test CCD to `payTo` with a plain Concordium transfer.
//   3. Buyer repeats the request with header  x-payment-tx: <txHash>.
//   4. Service verifies the payment on-chain via the official wallet-proxy
//      (finalized + success + recipient == seller + amount >= price), then
//      delivers the snapshot JSON (the work artifact).
//
// Honest scoping: there is no official Concordium x402 facilitator; this is
// the x402 protocol shape (402 + payment requirements + proof header +
// verify-then-deliver) with settlement on Concordium rails instead of an
// EVM facilitator. The work itself is the same snapshot engine as the
// x402-api project (~/workspace/x402-api/src/snapshot.js).
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');
const ccd = require('./lib/ccd.js');

const SELLER = '3Jvn2qBdZibreRBkcHLotJJjUMLrNfRkNkEacG9YyUJpy94VYA';
const PRICE_MICRO_CCD = 1000000n; // 1 test CCD
const PORT = process.env.SELLER_PORT ? Number(process.env.SELLER_PORT) : 4021;

const usedPayments = new Set(); // one payment == one delivery

async function verifyPayment(txHash, buyerHint) {
  const s = await ccd.getSubmissionStatus(txHash);
  if (!s || s.status !== 'finalized' || s.outcome !== 'success') {
    return { ok: false, reason: 'payment tx not finalized/successful' };
  }
  if (s.to !== SELLER) return { ok: false, reason: 'payment recipient is not the seller' };
  if (BigInt(s.amount || '0') < PRICE_MICRO_CCD) return { ok: false, reason: 'payment amount below price' };
  if (buyerHint && s.sender !== buyerHint) return { ok: false, reason: 'payment sender mismatch' };
  if (usedPayments.has(txHash)) return { ok: false, reason: 'payment already redeemed' };
  return { ok: true, status: s };
}

async function main() {
  const snapshotMod = await import(pathToFileURL(path.join(__dirname, '..', '..', 'x402-api', 'src', 'snapshot.js')).href);
  const server = http.createServer(async (req, res) => {
    const send = (code, obj) => {
      const body = typeof obj === 'string' ? obj : JSON.stringify(obj);
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(body);
    };
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/health') return send(200, { ok: true, seller: SELLER, network: 'concordium:testnet' });
      if (url.pathname !== '/v1/token-safety') return send(404, { error: 'not found' });
      const chain = url.searchParams.get('chain') || 'base';
      const address = url.searchParams.get('address');
      if (!address) return send(400, { error: 'address query parameter required' });

      const paymentTx = req.headers['x-payment-tx'];
      if (!paymentTx) {
        return send(402, {
          error: 'payment required',
          accepts: [{
            scheme: 'concordium-transfer',
            network: 'concordium:testnet',
            amountMicroCcd: PRICE_MICRO_CCD.toString(),
            amountCcd: '1',
            payTo: SELLER,
            resource: url.pathname,
            description: 'Token Safety Snapshot (one token, one chain)',
            proofHeader: 'x-payment-tx: <concordium payment transaction hash>',
          }],
        });
      }
      const v = await verifyPayment(String(paymentTx), req.headers['x-buyer-account'] || null);
      if (!v.ok) return send(402, { error: 'payment not accepted', reason: v.reason });
      usedPayments.add(String(paymentTx));

      const snap = await snapshotMod.getTokenSafetySnapshot(chain, address);
      return send(200, snap);
    } catch (e) {
      return send(500, { error: String(e && e.message || e).slice(0, 300) });
    }
  });
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`seller-service listening on http://127.0.0.1:${PORT} (payTo ${SELLER}, price 1 test CCD)`);
  });
}

main().catch((e) => { console.error('seller-service failed:', e.message); process.exit(1); });
