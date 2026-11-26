// Step 2: create a SECOND testnet identity + account for the buyer agent,
// replicating the phase-1 v0 flow exactly:
//   id-client create-id-use-data -> start-ip -> id-service initiate URL ->
//   id-verifier mock form (agent persona attributes only, NO documents) ->
//   identity object -> id-client create-credential (index 1, keys we hold) ->
//   wallet-proxy PUT /v0/submitCredential -> faucet drop.
// All key material lands in mode-600 files and is NEVER printed.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const KEYS = path.join(ROOT, 'keys');
const DB_SRC = path.join(KEYS, 'id-client-db');
const DB = path.join(KEYS, 'buyer-db');
const ID_CLIENT = '/home/hatch/workspace/tools/id-client';
const PTY = '/tmp/run_pty2.py';
const PROXY = 'https://wallet-proxy.testnet.concordium.com';

const PERSONA = {
  firstName: 'Raka',
  lastName: 'Aditama',
  dob: '19950505',
  sex: 'Male',
  nationality: 'IDN',
  countryOfResidence: 'IDN',
  expiry: '2030-01',
};

function runPty(args) {
  const out = execFileSync('python3', [PTY, ID_CLIENT, ...args], { encoding: 'utf8', timeout: 240000 });
  const tail = out.splitlines ? out : out;
  return out;
}

async function main() {
  fs.mkdirSync(DB, { recursive: true });
  for (const f of ['global.json', 'identity_providers.json', 'anonymity_revokers.json', 'identity_provider-0.pub.json']) {
    fs.copyFileSync(path.join(DB_SRC, f), path.join(DB, f));
  }
  const idUseData = path.join(KEYS, 'buyer-id-use-data.json');
  const chi = path.join(KEYS, 'buyer-chi.json');
  const aci = path.join(KEYS, 'buyer-aci.json');
  const pio = path.join(KEYS, 'buyer-pio.json');

  if (!fs.existsSync(idUseData)) {
    console.log('creating id use data…');
    runPty(['create-id-use-data', '--out', idUseData]);
  }
  // create-id-use-data writes one file containing chi+aci; split if needed:
  // start-ip wants --chi (credential holder information). Phase-1 layout had
  // separate chi.json/aci-v0.json produced by this same tool chain; inspect.
  const iud = JSON.parse(fs.readFileSync(idUseData, 'utf8'));
  console.log('id-use-data top-level keys:', Object.keys(iud));

  if (!fs.existsSync(pio)) {
    console.log('running start-ip…');
    // If the file embeds chi under a key, extract it to its own file.
    let chiFile = idUseData;
    const chiObj = iud.value && iud.value.aci && iud.value.aci.credentialHolderInformation;
    if (chiObj) { fs.writeFileSync(chi, JSON.stringify(chiObj)); fs.chmodSync(chi, 0o600); chiFile = chi; }
    const out = runPty([
      'start-ip',
      '--chi', chiFile,
      '--global', path.join(DB, 'global.json'),
      '--ips', path.join(DB, 'identity_providers.json'),
      '--ars', path.join(DB, 'anonymity_revokers.json'),
      '--ip', '0',
      '--ar-threshold', '2',
      '--selected-ars', '1', '2', '3',
      '--public', pio,
      '--private', aci,
    ]);
    console.log('start-ip tail:', out.slice(-300));
  }
  const pioJson = JSON.parse(fs.readFileSync(pio, 'utf8'));
  console.log('pio keys:', Object.keys(pioJson));

  // --- id-service v0 initiate + verifier form dance ---
  // (The v1 initiation endpoint 500s on the live testnet service — phase-1
  // finding — so use /api/v0/identity with state + redirect_uri params.)
  const state = encodeURIComponent(JSON.stringify({ idObjectRequest: pioJson }));
  const redirectUri = 'https://example.com/concordium-callback';
  const initiateUrl = `https://id-service.testnet.concordium.com/api/v0/identity?state=${state}&redirect_uri=${encodeURIComponent(redirectUri)}`;
  let r1 = await fetch(initiateUrl, { redirect: 'manual' });
  let verifierUrl = r1.headers.get('location');
  if (!verifierUrl) {
    // Fallback: POST JSON body form.
    r1 = await fetch('https://id-service.testnet.concordium.com/api/v0/identity', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idObjectRequest: pioJson, redirectURI: redirectUri }),
      redirect: 'manual',
    });
    verifierUrl = r1.headers.get('location');
  }
  if (!verifierUrl) throw new Error(`initiate: HTTP ${r1.status}, no Location`);
  console.log('verifier url host:', new URL(verifierUrl).host);

  const r2 = await fetch(verifierUrl);
  const formHtml = await r2.text();
  const hidden = {};
  for (const m of formHtml.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const name = /name="([^"]*)"/.exec(m[0]);
    const value = /value="([^"]*)"/.exec(m[0]);
    if (name) hidden[name[1]] = value ? value[1] : '';
  }
  console.log('hidden fields:', Object.keys(hidden));

  const form = new URLSearchParams();
  for (const [k, v] of Object.entries(hidden)) form.set(k, v);
  for (const [k, v] of Object.entries(PERSONA)) form.set(k, v);
  for (const k of ['idDocType', 'idDocNo', 'idDocIssuer', 'idDocIssuedAt', 'idDocExpiresAt', 'nationalIdNo', 'taxIdNo']) form.set(k, '');
  const submitUrl = new URL('/api/submit', verifierUrl).toString();
  const r3 = await fetch(submitUrl, { method: 'POST', body: form, redirect: 'manual' });
  let loc = r3.headers.get('location');
  console.log('submit HTTP', r3.status, 'location:', loc ? loc.slice(0, 110) : null);
  if (!loc) {
    const body = await r3.text();
    throw new Error('verifier submit did not redirect: ' + body.slice(0, 300));
  }
  // Verifier forwards to id-service /api/v0/identity/create/<hash>, which
  // 302s to redirect_uri#code_uri=<identity object URL>. Follow one hop.
  if (loc.includes('/identity/create/')) {
    const r4 = await fetch(loc, { redirect: 'manual' });
    loc = r4.headers.get('location') || loc;
    console.log('create hop -> ', loc.slice(0, 110));
  }
  let idObject = null;
  const frag = loc.includes('#') ? loc.split('#')[1] : '';
  const fragParams = new URLSearchParams(frag);
  const codeUri = fragParams.get('code_uri');
  if (codeUri) {
    // Poll the code_uri until status done.
    for (let i = 0; i < 15 && !idObject; i++) {
      const rr = await fetch(codeUri);
      const jj = await rr.json();
      if (jj.status === 'done' && jj.token && jj.token.identityObject) idObject = jj.token.identityObject;
      else if (jj.status === 'error') throw new Error('identity issuance error: ' + (jj.detail || ''));
      else await new Promise((r) => setTimeout(r, 2000));
    }
  }
  if (!idObject) {
    fs.writeFileSync(path.join(KEYS, 'buyer-callback-debug.txt'), loc);
    throw new Error('could not extract identity object; see buyer-callback-debug.txt');
  }
  const idObjFile = path.join(KEYS, 'buyer-identity-object-v0.json');
  fs.writeFileSync(idObjFile, JSON.stringify(idObject));
  fs.chmodSync(idObjFile, 0o600);
  console.log('identity object saved. keys:', Object.keys(idObject));

  // --- create credential (index 1 => account whose keys we hold) ---
  const credOut = path.join(KEYS, 'buyer-credential.json');
  const keysOut = path.join(KEYS, 'buyer-account-keys.json');
  if (!fs.existsSync(credOut)) {
    console.log('creating credential…');
    const out = runPty([
      'create-credential',
      '--id-object', idObjFile,
      '--private', aci,
      '--ip-info', path.join(DB, 'identity_provider-0.pub.json'),
      '--global', path.join(DB, 'global.json'),
      '--ars', path.join(DB, 'anonymity_revokers.json'),
      '--expiry', '86400',
      '--index', '1',
      '--keys-out', keysOut,
      '--out', credOut,
    ]);
    console.log('create-credential tail:', out.slice(-300));
  }
  const keys = JSON.parse(fs.readFileSync(keysOut, 'utf8'));
  const buyerAddress = keys.address;
  console.log('buyer account address:', buyerAddress);
  fs.chmodSync(keysOut, 0o600);
  fs.chmodSync(credOut, 0o600);

  // --- deploy credential via wallet-proxy ---
  const credPayload = fs.readFileSync(credOut, 'utf8');
  const r5 = await fetch(PROXY + '/v0/submitCredential', {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: credPayload,
  });
  const t5 = await r5.text();
  console.log('submitCredential HTTP', r5.status, t5.slice(0, 200));
  if (!r5.ok) throw new Error('credential deployment rejected');
  const credTx = JSON.parse(t5).submissionId;

  // poll status
  for (let i = 0; i < 45; i++) {
    const s = await (await fetch(`${PROXY}/v0/submissionStatus/${credTx}`)).json();
    if (s.status === 'finalized') { console.log('credential finalized, outcome:', s.outcome); break; }
    if (i === 44) throw new Error('credential not finalized in time: ' + JSON.stringify(s).slice(0, 200));
    await new Promise((r) => setTimeout(r, 4000));
  }

  // --- faucet ---
  const r6 = await fetch(`${PROXY}/v0/testnetGTUDrop/${buyerAddress}`, { method: 'PUT' });
  const t6 = await r6.text();
  console.log('faucet HTTP', r6.status, t6.slice(0, 200));
  const bal = await (await fetch(`${PROXY}/v0/accBalance/${buyerAddress}`)).json();
  console.log('buyer finalized balance (microCCD):', bal.finalizedBalance.accountAmount);
  console.log('BUYER_CRED_TX=' + credTx);
  console.log('BUYER_ADDRESS=' + buyerAddress);
}

main().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
