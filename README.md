# KotaX Core (KTXC) Non-Custodial PWA Wallet

A lightweight, pure-JS, non-custodial Progressive Web App (PWA) wallet (**v1.0.0**) for **KotaX Core (`KTXC`)**.

- Works on **iOS / Android / PC** from a single codebase
- **Zero WASM** (`@scure/bip39`, `@scure/bip32`, `@noble/secp256k1`, `@noble/hashes`, `@scure/base`)
- **Keys & signing stay 100% in the browser** (never sent to any server)
- Local encrypted vault using **Web Crypto API (PBKDF2-SHA256 + AES-256-GCM)**

## KotaX Mainnet Parameters

| Parameter | Value |
| :--- | :--- |
| P2PKH Prefix | `45` (`K...`) |
| P2SH Prefix | `48` (`L...`) |
| WIF Prefix | `173` |
| BIP44 Derivation | `m/44'/5'/0'/0/0` |

## Development

```bash
npm install
npm run dev
```

## Verification Scripts

Requires local `kotaxd` / `kotax-cli` binaries:

```bash
npm run verify:keys   # Validate address & WIF descriptor match against kotaxd
npm run verify:tx     # End-to-end regtest UTXO -> sign -> sendrawtransaction test
```

## Production Build

```bash
npm run build
```

Static output is generated in `dist/`.

## Security Notice

This software is an early prototype. Always back up your 12-word mnemonic / WIF offline and test with small amounts first.
