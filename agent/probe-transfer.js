// Probe: buyer -> seller transfer of 1 test CCD; dump the wallet-proxy
// submissionStatus shape so the seller service can verify payments.
const path = require('path');
const ccd = require('./lib/ccd.js');
const sdk = ccd.sdk;

async function main() {
  const buyer = ccd.loadAccount(path.join(__dirname, '..', 'keys', 'buyer-account-keys.json'));
  const sellerAddr = '3Jvn2qBdZibreRBkcHLotJJjUMLrNfRkNkEacG9YyUJpy94VYA';
  const tx = sdk.Transaction.transfer({
    amount: sdk.CcdAmount.fromMicroCcd(1000000n),
    toAddress: sdk.AccountAddress.fromBase58(sellerAddr),
  });
  const r = await ccd.sendAndWait(tx, buyer);
  console.log('tx:', r.txHash, r.explorer, 'outcome:', r.status.outcome);
  console.log(JSON.stringify(r.status, null, 1));
}
main().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
