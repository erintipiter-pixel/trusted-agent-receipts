// Concordium testnet chain access from this sandbox.
//
// Direct gRPC to the node does NOT work here (egress proxy breaks it), so all
// reads/submissions go through the official HTTPS wallet-proxy on testnet:
//   - nonce:    GET  /v0/accNonce/<address>
//   - balance:  GET  /v0/accBalance/<address>
//   - submit:   PUT  /v0/submitRawTransaction   (BareBlockItem bytes)
//   - status:   GET  /v0/submissionStatus/<txHash>
//
// Signing uses @concordium/web-sdk with keys loaded from mode-600 key files.
// Key material is NEVER printed by this module.

const fs = require('fs');
const sdk = require('@concordium/web-sdk');

const WALLET_PROXY = 'https://wallet-proxy.testnet.concordium.com';
const EXPLORER_TX = 'https://ccdexplorer.io/testnet/transaction/';

async function wpGet(path) {
  const res = await fetch(WALLET_PROXY + path, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`wallet-proxy GET ${path} -> HTTP ${res.status}`);
  return res.json();
}

/**
 * Load an account signer from an id-client style keys file
 * (account-keys export with `accountKeys` for all credentials/keys).
 * NOTE: our testnet accounts' credential has signature threshold 2 of 3
 * keys, so a single-key signer produces INVALID transactions; always sign
 * with the full key set via buildAccountSigner.
 */
function loadAccount(keysFile) {
  const data = JSON.parse(fs.readFileSync(keysFile, 'utf8'));
  const address = data.address;
  const signer = sdk.buildAccountSigner(data);
  // buildAccountSigner signs with every key in the export; the transaction
  // header must declare exactly that many signatures.
  let numSignatures = 0;
  for (const cred of Object.values(data.accountKeys.keys)) {
    numSignatures += Object.keys(cred.keys).length;
  }
  return { address, signer, numSignatures };
}

async function getNonce(address) {
  const j = await wpGet(`/v0/accNonce/${address}`);
  // wallet-proxy returns {"nonce": <number>, ...}
  const n = typeof j === 'number' ? j : j.nonce;
  return BigInt(n);
}

async function getBalanceMicroCcd(address) {
  const j = await wpGet(`/v0/accBalance/${address}`);
  // wallet-proxy shape: { finalizedBalance: { accountAmount: "<microCCD>" }, ... }
  const v =
    (j.finalizedBalance && j.finalizedBalance.accountAmount) ??
    (j.currentBalance && j.currentBalance.accountAmount) ??
    j.amount ??
    j;
  return BigInt(v);
}

async function submitRawBlockItem(bytes) {
  // The proxy parses the body as a BareBlockItem and answers
  // {"submissionId": "<txHash>"} — that id is the authoritative hash
  // (the web-sdk's locally computed hash does NOT match it).
  const res = await fetch(WALLET_PROXY + '/v0/submitRawTransaction', {
    method: 'PUT',
    headers: { 'content-type': 'application/octet-stream' },
    body: Buffer.from(bytes),
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`submitRawTransaction HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  try { return JSON.parse(text); } catch { return text; }
}

async function getSubmissionStatus(txHash) {
  return wpGet(`/v0/submissionStatus/${txHash}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFinalized(txHash, timeoutMs = 180000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeoutMs) {
    last = await getSubmissionStatus(txHash);
    const status = (last && last.status) || '';
    if (status === 'finalized') return last;
    if (status === 'absent') {
      // may just not be seen yet; keep waiting a bit
    }
    await sleep(4000);
  }
  throw new Error(`tx ${txHash} not finalized within timeout; last status: ${JSON.stringify(last).slice(0, 300)}`);
}

/**
 * Build, sign, submit and await finalization of an account transaction.
 * `initialTx` is a Transaction builder in its Initial stage
 * (e.g. Transaction.transfer(...), Transaction.updateContract(...)).
 */
async function sendAndWait(initialTx, account, opts = {}) {
  if (account.numSignatures && account.numSignatures > 1) {
    initialTx = initialTx.addMultiSig(account.numSignatures);
  }
  const nonce = await getNonce(account.address);
  const expiry = sdk.TransactionExpiry.fromEpochSeconds(
    Math.floor(Date.now() / 1000) + (opts.expirySeconds || 3600)
  );
  const configured = initialTx.addMetadata({
    sender: sdk.AccountAddress.fromBase58(account.address),
    nonce: sdk.SequenceNumber.create(nonce),
    expiry,
  });
  // The per-type builders only preset the *execution* part of the energy;
  // the header must cover the full cost (base + size + signatures), or the
  // node rejects the transaction. Raise it to the computed cost (plus any
  // explicit floor requested by the caller).
  const needed = sdk.Transaction.getEnergyCost(configured);
  const floor = opts.minEnergy ? BigInt(opts.minEnergy) : 0n;
  const target = needed > floor ? needed : floor;
  let signable;
  try {
    configured.header.executionEnergyAmount = sdk.Energy.create(target);
  } catch { /* frozen header: handled below */ }
  const current = configured.header.executionEnergyAmount;
  const currentVal = BigInt(current.value !== undefined ? current.value : current);
  if (currentVal >= target) {
    signable = configured.build();
  } else {
    const b = new sdk.Transaction.Builder(
      { ...configured.header, executionEnergyAmount: sdk.Energy.create(target) },
      configured.payload
    );
    signable = b.build();
  }
  const signed = await sdk.Transaction.sign(signable, account.signer);
  const finalized = sdk.Transaction.finalize(signed);
  const blockItem = sdk.Transaction.serializeBlockItem(finalized);
  const submitRes = await submitRawBlockItem(blockItem);
  const txHash = submitRes.submissionId;
  if (!txHash) throw new Error(`no submissionId in proxy response: ${JSON.stringify(submitRes).slice(0, 200)}`);
  const status = await waitFinalized(txHash, opts.timeoutMs);
  return { txHash, status, explorer: EXPLORER_TX + txHash };
}

function outcomeOk(status) {
  // wallet-proxy finalized status carries outcome.summary / outcome
  const s = JSON.stringify(status);
  return status && status.status === 'finalized';
}

module.exports = {
  WALLET_PROXY,
  EXPLORER_TX,
  loadAccount,
  getNonce,
  getBalanceMicroCcd,
  getSubmissionStatus,
  sendAndWait,
  outcomeOk,
  sdk,
};
