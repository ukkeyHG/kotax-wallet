/**
 * KotaX Core (KTXC) network parameters.
 * Verified against src/kotax-core/src/chainparams.cpp
 */
export const NETWORKS = {
  mainnet: {
    id: 'mainnet',
    name: 'KotaX Mainnet',
    ticker: 'KTXC',
    pubKeyHash: 45,   // 0x2d -> starts with 'K'
    scriptHash: 48,   // 0x30 -> starts with 'L'
    wif: 173,         // 0xad
    bip44CoinType: 5, // Dash/KotaX coin type
    bip32: {
      public: 0x0488b21e,
      private: 0x0488ade4,
    },
    coinbaseMaturity: 101,
    dustLimitSat: 546,
    defaultFeeRateSatPerByte: 10, // ~0.0000226 KTXC for 1-in 2-out P2PKH
    minFeeSat: 1000,             // 0.00001 KTXC
  },
  regtest: {
    id: 'regtest',
    name: 'KotaX Regtest',
    ticker: 'tKTXC',
    pubKeyHash: 140,  // 0x8c
    scriptHash: 19,   // 0x13
    wif: 239,         // 0xef
    bip44CoinType: 1,
    bip32: {
      public: 0x043587cf,
      private: 0x04358394,
    },
    coinbaseMaturity: 101,
    dustLimitSat: 546,
    defaultFeeRateSatPerByte: 10,
    minFeeSat: 1000,
  },
};

export const COIN = 100_000_000;

export function getNetwork(networkId = 'mainnet') {
  const net = NETWORKS[networkId];
  if (!net) {
    throw new Error(`Unknown network: ${networkId}`);
  }
  return net;
}

export function getDerivationPath(networkId = 'mainnet', index = 0, change = 0) {
  const net = getNetwork(networkId);
  return `m/44'/${net.bip44CoinType}'/0'/${change}/${index}`;
}
