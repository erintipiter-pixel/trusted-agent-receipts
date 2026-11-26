// Deploy + initialize the `trusted-agent-receipts` contract on testnet
// from the seller account. Saves the deployment record to
// agent/receipts-deployment.json.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ccd = require('./lib/ccd.js');
const sdk = ccd.sdk;

const DIR = __dirname;
const MODULE_FILE = path.join(
  DIR, '..', 'contracts', 'trusted-agent-receipts', 'concordium-out', 'module.wasm.v1'
);
const SELLER_KEYS = path.join(DIR, '..', 'keys', 'account-keys-1.json');

async function main() {
  const seller = ccd.loadAccount(SELLER_KEYS);
  const moduleBytes = fs.readFileSync(MODULE_FILE);
  const moduleRefHex = crypto.createHash('sha256').update(moduleBytes).digest('hex');
  console.log('module bytes:', moduleBytes.length, 'sha256(module):', moduleRefHex);
  console.log('seller balance (microCCD):', (await ccd.getBalanceMicroCcd(seller.address)).toString());

  // 1) Deploy module (skip if a previous run already deployed it)
  let dep = null;
  const priorPath = path.join(DIR, 'receipts-deploy-status.json');
  if (fs.existsSync(priorPath)) {
    console.log('module already deployed in a previous run; reusing sha256 as module ref');
  } else {
    const deployTx = sdk.Transaction.deployModule({ source: new Uint8Array(moduleBytes) });
    dep = await ccd.sendAndWait(deployTx, seller, { minEnergy: 300000 });
    console.log('deploy tx:', dep.txHash, dep.explorer, 'outcome:', dep.status.outcome);
    fs.writeFileSync(priorPath, JSON.stringify({ txHash: dep.txHash, status: dep.status }, null, 1));
  }
  // Concordium module reference == SHA-256 of the deployed module bytes.
  const moduleRef = moduleRefHex;

  // 2) Initialize the contract (empty init params)
  const initTx = sdk.Transaction.initContract({
    amount: sdk.CcdAmount.fromMicroCcd(0n),
    moduleRef: sdk.ModuleReference.fromHexString(moduleRef),
    initName: sdk.ContractName.fromString('trusted-agent-receipts'),
    param: sdk.Parameter.empty(),
  }, sdk.Energy.create(50000));
  const ini = await ccd.sendAndWait(initTx, seller, { minEnergy: 60000 });
  console.log('init tx:', ini.txHash, ini.explorer, 'outcome:', ini.status.outcome);
  fs.writeFileSync(path.join(DIR, 'receipts-init-status.json'), JSON.stringify(ini.status, null, 1));

  // Extract the new contract address: the wallet-proxy init status is FLAT
  // ({address: {index, subindex}, moduleRef, outcome, ...}) — check that
  // first, then fall back to scanning a trace array.
  let contractAddress = null;
  if (ini.status.address && typeof ini.status.address.index !== 'undefined') {
    contractAddress = { index: Number(ini.status.address.index), subindex: Number(ini.status.address.subindex || 0) };
  }
  for (const el of ini.status.trace || []) {
    if (contractAddress) break;
    if (el && el.address && typeof el.address.index !== 'undefined') {
      contractAddress = { index: Number(el.address.index), subindex: Number(el.address.subindex || 0) };
      break;
    }
    if (el && el.type === 'initialized' && el.address) {
      contractAddress = { index: Number(el.address.index), subindex: Number(el.address.subindex || 0) };
      break;
    }
  }
  console.log('contract address:', JSON.stringify(contractAddress));

  const record = {
    contract: 'trusted-agent-receipts',
    module_file: MODULE_FILE,
    module_sha256: moduleRefHex,
    module_ref_used: moduleRef,
    // Deploy tx of the first (successful) run of this script.
    deploy_tx: dep ? dep.txHash : '5f3cde9431bcff18da10a3aefd87e399dcd3f7d0f57382a1a719fc92496aae44',
    deploy_explorer: ccd.EXPLORER_TX + (dep ? dep.txHash : '5f3cde9431bcff18da10a3aefd87e399dcd3f7d0f57382a1a719fc92496aae44'),
    init_tx: ini.txHash,
    init_explorer: ini.explorer,
    contract_address: contractAddress,
    deployed_by: seller.address,
    at: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(DIR, 'receipts-deployment.json'), JSON.stringify(record, null, 1));
  console.log('saved receipts-deployment.json');
}

main().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
