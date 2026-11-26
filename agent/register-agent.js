// Step 1b: register the seller agent in the official Concordium Agent
// Registry (testnet CIS-8004 <12802,0>) with the CIS-8 external reference to
// the agent's EVM key, and an ERC-8004 Agent Card anchored by SHA-256 hash.
//
// Card hosting: the card's canonical `url` is the public-repo raw URL that
// phase 3 will create; until then the identical bytes are hosted at an
// interim public Muse-storage URL and THAT url is registered as agent_uri
// (verify only compares fetched bytes vs the on-chain hash). Phase 3
// re-hosts the same bytes at the canonical URL and calls setAgentURI.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { loadAccount, sendAndWait, sdk } = require('./lib/ccd');
const { callTool } = require('./lib/mcp');

const SELLER_KEYS = path.join(__dirname, '..', 'keys', 'account-keys-1.json');
const CANONICAL_CARD_URL = 'https://raw.githubusercontent.com/erintipiter-pixel/trusted-agent-receipts/main/agent-card.json';
const CIS8 = { index: 12801, subindex: 0 };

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
  const cis8ctx = JSON.parse(fs.readFileSync(path.join(__dirname, 'cis8-context.json'), 'utf8'));

  // The registry normalized our key to compressed form; use exactly the
  // record owner_of_key returned for the external reference.
  const ownerRec = await callTool('owner_of_key', {
    network: 'testnet',
    external_key: { namespace: cis8ctx.namespace, key_type: cis8ctx.key_type, public_key_hex: cis8ctx.public_key_hex },
  });
  const extKey = {
    namespace: ownerRec.external_key.namespace,
    key_type: ownerRec.external_key.key_type,
    public_key_hex: ownerRec.external_key.public_key_hex,
  };
  console.log('cis8 key record (as stored):', JSON.stringify(extKey).slice(0, 160));

  const cardRes = await callTool('build_agent_card', {
    network: 'testnet',
    name: 'Token Safety Snapshot',
    description: 'Pay-per-call token safety analysis for AI agents (contract verification, honeypot and risk signals across EVM chains), sold over x402. On Concordium it operates as a registered, badge-verified agent whose every paid job leaves a publicly verifiable on-chain work receipt (Trusted Agent Receipts).',
    agent_uri: CANONICAL_CARD_URL,
    owner_account: seller.address,
    agent_wallet: seller.address,
    skills: [
      { id: 'token-safety-snapshot', name: 'Token Safety Snapshot', description: 'Returns a safety snapshot for an EVM token: source verification, honeypot check, holder/liquidity risk signals.', tags: ['security', 'x402', 'api'] },
      { id: 'work-receipts', name: 'Verifiable Work Receipts', description: 'Issues AgentLedger-style receipts anchored on Concordium testnet for every completed paid job.', tags: ['accountability', 'audit-trail'] },
    ],
  });
  console.log('build_agent_card keys:', Object.keys(cardRes));
  const cardJson = cardRes.agent_card_json || cardRes.card_json || cardRes.card || cardRes.json;
  const cardHash = cardRes.metadata_hash_hex || cardRes.sha256 || cardRes.hash;
  if (!cardJson || !cardHash) throw new Error('unexpected card response: ' + JSON.stringify(cardRes).slice(0, 400));
  const cardText = typeof cardJson === 'string' ? cardJson : JSON.stringify(cardJson, null, 2);
  const cardFile = path.join(__dirname, 'hosting', 'agent-card.json');
  fs.writeFileSync(cardFile, cardText);
  console.log('card bytes:', Buffer.byteLength(cardText), 'hash:', cardHash);

  // Host the exact bytes at an interim public URL.
  const up = JSON.parse(execFileSync('/opt/hatch/bin/remote-storage', ['upload-file', '--path', cardFile], { encoding: 'utf8' }));
  console.log('interim card url:', up.url, 'expires:', up.expires_at);

  const built = await callTool('build_register', {
    network: 'testnet',
    sender: seller.address,
    agent_uri: up.url,
    metadata_hash_hex: cardHash,
    external_reference: {
      contract_address: CIS8,
      kind: 'Cis8',
      key: extKey,
    },
  });
  console.log('build_register:', built.receive_name, 'energy', built.suggested_energy);
  fs.writeFileSync(path.join(__dirname, 'register-built.json'), JSON.stringify(built, null, 2));

  const { txHash, explorer, status } = await submitBuilt(built, seller);
  console.log('register tx:', txHash);
  console.log('explorer:', explorer);
  console.log('outcome:', status.outcome);
  if (status.outcome !== 'success') { console.log(JSON.stringify(status).slice(0, 800)); process.exit(1); }

  const mine = await callTool('agents_by_owner', { network: 'testnet', owner_account: seller.address });
  console.log('agents_by_owner:', JSON.stringify(mine).slice(0, 600));
  fs.writeFileSync(path.join(__dirname, 'registration-result.json'), JSON.stringify({
    register_tx: txHash, explorer, interim_card_url: up.url, interim_expires: up.expires_at,
    canonical_card_url: CANONICAL_CARD_URL, card_hash: cardHash, agents_by_owner: mine,
  }, null, 2));
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
