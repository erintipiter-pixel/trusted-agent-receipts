// Step 1c: upgrade the Agent Card with the official "Verified by Concordium"
// badge block (build_agent_badge with the minted token_id), re-host the new
// bytes, pin the new hash on-chain via setAgentURI, and re-verify.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { loadAccount, sendAndWait, sdk } = require('./lib/ccd');
const { callTool } = require('./lib/mcp');

const SELLER_KEYS = path.join(__dirname, '..', 'keys', 'account-keys-1.json');
const TOKEN_ID = 1517;
const BADGE = 'JyP9YMpZiLonUUpnUG9Xc';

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
  const currentCard = fs.readFileSync(cardFile, 'utf8');

  const badged = await callTool('build_agent_badge', {
    network: 'testnet',
    card_json: currentCard,
    owner_account: seller.address,
    token_id: TOKEN_ID,
    agent_wallet: seller.address,
  });
  const newCard = badged.agent_card_json || badged.card_json || badged.card;
  const newHash = badged.metadata_hash_hex || badged.sha256 || badged.hash;
  if (!newCard || !newHash) throw new Error('unexpected badge response keys: ' + Object.keys(badged).join(','));
  const newText = typeof newCard === 'string' ? newCard : JSON.stringify(newCard, null, 2);
  fs.writeFileSync(cardFile, newText);
  console.log('card v2 bytes:', Buffer.byteLength(newText), 'hash:', newHash);

  const up = JSON.parse(execFileSync('/opt/hatch/bin/remote-storage', ['upload-file', '--path', cardFile], { encoding: 'utf8' }));
  console.log('interim card v2 url:', up.url, 'expires:', up.expires_at);

  const built = await callTool('build_set_agent_uri', {
    network: 'testnet',
    token_id: TOKEN_ID,
    agent_uri: up.url,
    metadata_hash_hex: newHash,
    sender: seller.address,
  });
  const { txHash, explorer, status } = await submitBuilt(built, seller);
  console.log('setAgentURI tx:', txHash);
  console.log('explorer:', explorer);
  console.log('outcome:', status.outcome);
  if (status.outcome !== 'success') process.exit(1);

  const v = await callTool('verify_agent_card', { network: 'testnet', token_id: TOKEN_ID });
  console.log('verify_agent_card v2:', JSON.stringify(v).slice(0, 400));
  const chk = await callTool('check_badge', { network: 'testnet', id: BADGE });
  console.log('check_badge:', JSON.stringify(chk).slice(0, 700));

  fs.writeFileSync(path.join(__dirname, 'registration-result.json'), JSON.stringify({
    token_id: TOKEN_ID, badge_token_address: BADGE,
    register_tx: '1436a1f48568cf8b61ed661ec51dea072c49ab4d966e463414e126334a720b40',
    cis8_tx: '359d94f789b8981318754c601220492462b95acb4ab34f7d8653653ef6760e10',
    set_agent_uri_tx: txHash,
    card_v2_hash: newHash, card_v2_interim_url: up.url, card_v2_expires: up.expires_at,
    canonical_card_url: 'https://raw.githubusercontent.com/erintipiter-pixel/trusted-agent-receipts/main/agent-card.json',
  }, null, 2));
  console.log('registration-result.json updated');
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
