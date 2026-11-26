# Testnet account — BUYER agent (second agent)

Created in Fase Bangun 2 as the independent counterparty for the demo.
Separate identity, separate keys (all mode 600 in `keys/`, never printed).

- Persona (agent-only, mock testnet verifier, all document fields empty):
  Raka Aditama, dob 19950505, nationality IDN, countryOfResidence IDN,
  idDocExpires 2030-01. No real documents, no owner data.
- Identity flow: official testnet IP v0 flow (same as seller) —
  `id-service.testnet.concordium.com` + mock verifier form; id-client chain
  `create-id-use-data` → `start-ip --ar-threshold 2 --selected-ars 1 2 3` →
  `create-credential --index 1 --expiry 86400` (no attributes revealed) →
  `PUT /v0/submitCredential` via wallet-proxy.
- **Buyer account: `4MMRk7uBmoVXBrC4H7pzvMxtX9XddJTfbHo3221gRNazjHRMCu`**
  - Credential deployment tx:
    `b612736fa0d07de9070918d45165ee01da4ceab09a5c5feea37181f3af4f61a1`
    https://ccdexplorer.io/testnet/transaction/b612736fa0d07de9070918d45165ee01da4ceab09a5c5feea37181f3af4f61a1
  - Faucet tx (20,000 test CCD):
    `bc5859f99b97218b115c341a073da8248b3b3e7a450d8adcfeaff5e26bfaf26d`
    https://ccdexplorer.io/testnet/transaction/bc5859f99b97218b115c341a073da8248b3b3e7a450d8adcfeaff5e26bfaf26d
  - Account on CCDExplorer:
    https://ccdexplorer.io/testnet/account/4MMRk7uBmoVXBrC4H7pzvMxtX9XddJTfbHo3221gRNazjHRMCu
- Keys: `keys/buyer-account-keys.json` (+ buyer identity/credential material in
  `keys/buyer-*`), mode 600. Credential signature threshold is 2-of-3 keys,
  same as the seller — signing always uses the full key set.
- Role in the demo: verifies the seller's registry badge via the official MCP,
  pays 1 test CCD for one Token Safety Snapshot, receives the artifact, and
  the resulting receipt is publicly verifiable against its payment tx.
