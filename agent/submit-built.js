// Submit an MCP-builder payload ({contract_address, receive_name,
// parameter_hex, suggested_energy}) as a Concordium contract update.
// Usage: node submit-built.js <built.json> <keys.json> [energyMargin]
const fs = require('fs');
const path = require('path');
const { loadAccount, sendAndWait, sdk } = require('./lib/ccd');

(async () => {
  const [builtFile, keysFile, marginStr] = process.argv.slice(2);
  if (!builtFile || !keysFile) { console.error('usage: node submit-built.js <built.json> <keys.json> [energyMargin]'); process.exit(2); }
  const built = JSON.parse(fs.readFileSync(builtFile, 'utf8'));
  const account = loadAccount(path.resolve(keysFile));
  const margin = marginStr ? BigInt(marginStr) : 5000n;
  const energy = BigInt(built.suggested_energy || 20000) + margin;

  const tx = sdk.Transaction.updateContract(
    {
      amount: sdk.CcdAmount.fromMicroCcd(0n),
      address: sdk.ContractAddress.create(BigInt(built.contract_address.index), BigInt(built.contract_address.subindex)),
      receiveName: sdk.ReceiveName.fromString(built.receive_name),
      message: sdk.Parameter.fromHexString(built.parameter_hex),
    },
    sdk.Energy.create(energy)
  );
  console.log(`submitting ${built.receive_name} to <${built.contract_address.index},${built.contract_address.subindex}> from ${account.address} (energy cap ${energy})`);
  const { txHash, explorer, status } = await sendAndWait(tx, account, { minEnergy: energy });
  console.log('txHash:', txHash);
  console.log('explorer:', explorer);
  console.log('outcome:', status.outcome);
  console.log('status json:', JSON.stringify(status).slice(0, 1200));
  if (status.outcome !== 'success') process.exit(1);
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
