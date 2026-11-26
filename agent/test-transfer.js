// Pipeline smoke test: 0.001 CCD self-transfer on testnet via wallet-proxy.
const path = require('path');
const { loadAccount, sendAndWait, getBalanceMicroCcd, sdk } = require('./lib/ccd');

(async () => {
  const keysFile = path.join(__dirname, '..', 'keys', 'account-keys-1.json');
  const acct = loadAccount(keysFile);
  console.log('sender:', acct.address);
  const before = await getBalanceMicroCcd(acct.address);
  console.log('balance before (microCCD):', before.toString());

  const tx = sdk.Transaction.transfer({
    amount: sdk.CcdAmount.fromMicroCcd(1000n),
    toAddress: sdk.AccountAddress.fromBase58(acct.address),
  });
  const { txHash, explorer, status } = await sendAndWait(tx, acct);
  console.log('txHash:', txHash);
  console.log('explorer:', explorer);
  console.log('status:', JSON.stringify(status).slice(0, 500));
  const after = await getBalanceMicroCcd(acct.address);
  console.log('balance after (microCCD):', after.toString());
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
