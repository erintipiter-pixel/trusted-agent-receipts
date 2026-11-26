// Phase 3 step 1: extend Agent Card availability.
// The card BYTES do not change (hash stays 2b3d334b…700b). We re-upload the
// identical file to Muse storage for a fresh expiry window, then re-pin the
// same hash on-chain with setAgentURI pointing at the new URL.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { loadAccount, sendAndWait, sdk } = require('./lib/ccd');
const { callTool } = require('./lib/mcp');

const SELLER_KEYS = path.join(__dirname, '..', 'keys', 'account-keys-1.json');
const TOKEN_ID = 1517;
const EXPECTED_HASH = '2b3d334b9e2650a2bc5ebb9b332da92749db0724db5bac231e88b55799d8700b';

async function submitBuilt(built, account) {
  const energy = BigInt(built.suggested_energy || 30000) + 5000n;
  const tx = sdk.Transaction.updateContract(
    {
      amount: sdk.CcdAmount.fromMicroCcd(0n),
      address: sdk.ContractAddress.create(BigInt(built.contract_address.index), BigInt(built.contract_address.subindex)),
      receiveName: sdk.ReceiveName.fromString(built.receive_name),
      message: sdk.Parameter.fromHexString(built.parameter_hex),
    },
    sdk.Energy.create(energy)
  );
  return sendAndWait(tx, account, { minEnergy: energy });
}

(async () => {
  const seller = loadAccount(SELLER_KEYS);
  const cardFile = path.join(__dirname, 'hosting', 'agent-card.json');
  const bytes = fs.readFileSync(cardFile);
  const hashBefore = crypto.createHash('sha256').update(bytes).digest('hex');
  console.log('card bytes:', bytes.length, 'sha256:', hashBefore);
  if (hashBefore !== EXPECTED_HASH) throw new Error('local card hash mismatch — aborting');

  const up = JSON.parse(execFileSync('/opt/hatch/bin/remote-storage', ['upload-file', '--path', cardFile], { encoding: 'utf8' }));
  console.log('new interim url:', up.url);
  console.log('new expiry:', up.expires_at);

  // Sanity: fetch the uploaded copy and confirm byte-identical hash.
  const res = await fetch(up.url);
  if (!res.ok) throw new Error('uploaded card fetch HTTP ' + res.status);
  const remote = Buffer.from(await res.arrayBuffer());
  const hashRemote = crypto.createHash('sha256').update(remote).digest('hex');
  console.log('uploaded copy sha256:', hashRemote, 'bytes:', remote.length);
  if (hashRemote !== EXPECTED_HASH) throw new Error('uploaded copy hash mismatch — aborting before setAgentURI');

  const built = await callTool('build_set_agent_uri', {
    network: 'testnet',
    token_id: TOKEN_ID,
    agent_uri: up.url,
    metadata_hash_hex: EXPECTED_HASH,
    sender: seller.address,
  });
  const { txHash, explorer, status } = await submitBuilt(built, seller);
  console.log('setAgentURI tx:', txHash);
  console.log('explorer:', explorer);
  console.log('outcome:', status.outcome);
  if (status.outcome !== 'success') process.exit(1);

  const v = await callTool('verify_agent_card', { network: 'testnet', token_id: TOKEN_ID });
  console.log('verify_agent_card:', JSON.stringify(v).slice(0, 600));

  const reg = JSON.parse(fs.readFileSync(path.join(__dirname, 'registration-result.json'), 'utf8'));
  reg.card_refresh_phase3 = {
    set_agent_uri_tx: txHash,
    url: up.url,
    expires: up.expires_at,
    hash: EXPECTED_HASH,
    refreshed_at: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(__dirname, 'registration-result.json'), JSON.stringify(reg, null, 2));
  console.log('registration-result.json updated');
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
