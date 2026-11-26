// Step 1a: CIS-8 external key binding — prove on testnet that our Concordium
// account controls the agent's EVM address 0x36384443492a0c408edea15ce3f463f2b8989c03.
// Flow (official docs): build_cis8_canonical_bytes -> personal-sign with the
// EVM key -> build_cis8_register -> sign+submit with the Concordium account.
// Keys are loaded from mode-600 files and NEVER printed.
const fs = require('fs');
const path = require('path');
const { privateKeyToAccount } = require('viem/accounts');
const { loadAccount, sendAndWait, sdk } = require('./lib/ccd');
const { callTool } = require('./lib/mcp');

const SELLER_KEYS = path.join(__dirname, '..', 'keys', 'account-keys-1.json');
const EVM_KEY_FILE = process.env.AGENT_EVM_KEY_FILE || path.join(__dirname, '..', 'keys', 'agent-evm.key');
const EVM_ADDRESS = '0x36384443492a0c408edea15ce3f463f2b8989c03';
const NAMESPACE = 'eip155:8453'; // Base — the chain where the agent's x402 payTo lives
const KEY_TYPE = 'secp256k1-uncompressed';
const CIS8 = { index: 12801n, subindex: 0n };

function loadEvmAccount() {
  const raw = fs.readFileSync(EVM_KEY_FILE, 'utf8').trim();
  let key = null;
  try {
    const j = JSON.parse(raw);
    key = j.privateKey || j.private_key || j.key || null;
  } catch { /* not JSON */ }
  if (!key) {
    const m = raw.match(/0x[0-9a-fA-F]{64}/);
    if (m) key = m[0];
  }
  if (!key) throw new Error('could not parse EVM private key file (no key printed)');
  if (!key.startsWith('0x')) key = '0x' + key;
  const acct = privateKeyToAccount(key);
  if (acct.address.toLowerCase() !== EVM_ADDRESS.toLowerCase()) {
    throw new Error(`EVM key file address mismatch: got ${acct.address}`);
  }
  return acct;
}

(async () => {
  const seller = loadAccount(SELLER_KEYS);
  const evm = loadEvmAccount();
  console.log('concordium account:', seller.address);
  console.log('evm address verified against key file:', evm.address);
  const publicKeyHex = evm.publicKey.slice(2); // strip 0x, keep 04 prefix (uncompressed)
  console.log('evm public key bytes:', publicKeyHex.length / 2);

  const canon = await callTool('build_cis8_canonical_bytes', {
    network: 'testnet',
    concordium_account: seller.address,
    external_namespace: NAMESPACE,
    external_key_namespace: NAMESPACE,
    external_key_type: KEY_TYPE,
    external_public_key_hex: publicKeyHex,
    proof_scheme: 'ethereum-personal-sign',
  });
  const canonHex = typeof canon === 'string' ? canon : (canon.bytes_hex || canon.canonical_bytes_hex || canon.hex || canon.canonical_bytes);
  if (!canonHex) throw new Error('unexpected canonical bytes response: ' + JSON.stringify(canon).slice(0, 300));
  console.log('canonical bytes len:', canonHex.length / 2);

  const signature = await evm.signMessage({ message: { raw: '0x' + canonHex } });
  console.log('evm signature produced (len bytes):', (signature.length - 2) / 2);

  const built = await callTool('build_cis8_register', {
    network: 'testnet',
    external_key: { namespace: NAMESPACE, key_type: KEY_TYPE, public_key_hex: publicKeyHex },
    proof: { scheme: 'ethereum-personal-sign', signature_hex: signature.slice(2) },
    sender: seller.address,
  });
  console.log('build_cis8_register response keys:', Object.keys(built));
  console.log(JSON.stringify(built, (k, v) => (k === 'hex' && typeof v === 'string' ? v.slice(0, 40) + `…(${v.length / 2} bytes)` : v), 2).slice(0, 1500));

  fs.writeFileSync(path.join(__dirname, 'cis8-built.json'), JSON.stringify(built, null, 2));
  fs.writeFileSync(path.join(__dirname, 'cis8-context.json'), JSON.stringify({
    namespace: NAMESPACE, key_type: KEY_TYPE, public_key_hex: publicKeyHex,
    evm_address: EVM_ADDRESS, concordium_account: seller.address,
  }, null, 2));
  console.log('saved cis8-built.json + cis8-context.json');
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
