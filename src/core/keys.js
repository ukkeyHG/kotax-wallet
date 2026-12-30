import * as secp from '@noble/secp256k1';
import { sha256 } from '@noble/hashes/sha256';
import { ripemd160 } from '@noble/hashes/ripemd160';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { createBase58check } from '@scure/base';
import { HDKey } from '@scure/bip32';
import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { getDerivationPath, getNetwork } from './network.js';

const base58check = createBase58check(sha256);

export function doubleSha256(bytes) {
  return sha256(sha256(bytes));
}

export function hash160(bytes) {
  return ripemd160(sha256(bytes));
}

/**
 * Generate a BIP39 English mnemonic (12 words = 128 bits, 24 words = 256 bits).
 */
export function createMnemonic(strength = 128) {
  if (strength !== 128 && strength !== 256) {
    throw new Error('Mnemonic strength must be 128 (12 words) or 256 (24 words)');
  }
  return generateMnemonic(wordlist, strength);
}

export function isValidMnemonic(mnemonic) {
  if (typeof mnemonic !== 'string') return false;
  return validateMnemonic(mnemonic.trim().replace(/\s+/g, ' '), wordlist);
}

/**
 * Encode a 20-byte pubkey hash into a P2PKH address.
 */
export function pubKeyHashToAddress(pkh, networkId = 'mainnet') {
  if (!(pkh instanceof Uint8Array) || pkh.length !== 20) {
    throw new Error('pubKeyHash must be 20 bytes');
  }
  const net = getNetwork(networkId);
  const payload = new Uint8Array(21);
  payload[0] = net.pubKeyHash;
  payload.set(pkh, 1);
  return base58check.encode(payload);
}

/**
 * Encode a compressed public key (33 bytes) into a P2PKH address.
 */
export function pubKeyToAddress(pubKey, networkId = 'mainnet') {
  return pubKeyHashToAddress(hash160(pubKey), networkId);
}

/**
 * Encode a 32-byte private key into compressed WIF.
 */
export function privateKeyToWif(privateKey, networkId = 'mainnet', compressed = true) {
  if (!(privateKey instanceof Uint8Array) || privateKey.length !== 32) {
    throw new Error('privateKey must be 32 bytes');
  }
  const net = getNetwork(networkId);
  const payload = new Uint8Array(compressed ? 34 : 33);
  payload[0] = net.wif;
  payload.set(privateKey, 1);
  if (compressed) {
    payload[33] = 0x01;
  }
  return base58check.encode(payload);
}

/**
 * Decode a WIF string into { privateKey, compressed, networkId }.
 */
export function wifToPrivateKey(wif, expectedNetworkId = null) {
  if (typeof wif !== 'string' || wif.trim().length < 50) {
    throw new Error('Invalid WIF format');
  }
  const decoded = base58check.decode(wif.trim());
  if (decoded.length !== 33 && decoded.length !== 34) {
    throw new Error(`Invalid WIF payload length: ${decoded.length}`);
  }
  const version = decoded[0];
  let networkId = null;
  if (version === getNetwork('mainnet').wif) networkId = 'mainnet';
  else if (version === getNetwork('regtest').wif) networkId = 'regtest';
  else throw new Error(`Unsupported WIF prefix: ${version}`);

  if (expectedNetworkId && networkId !== expectedNetworkId) {
    throw new Error(`WIF network mismatch: expected ${expectedNetworkId}, got ${networkId}`);
  }

  const compressed = decoded.length === 34;
  if (compressed && decoded[33] !== 0x01) {
    throw new Error('Invalid WIF compression flag');
  }

  const privateKey = decoded.slice(1, 33);
  if (!secp.utils.isValidPrivateKey(privateKey)) {
    throw new Error('Invalid secp256k1 private key');
  }

  return { privateKey, compressed, networkId };
}

/**
 * Decode and validate a P2PKH or P2SH address for the given network.
 */
export function decodeAddress(address, networkId = 'mainnet') {
  if (typeof address !== 'string') {
    throw new Error('Address must be a string');
  }
  const net = getNetwork(networkId);
  const decoded = base58check.decode(address.trim());
  if (decoded.length !== 21) {
    throw new Error('Invalid address payload length');
  }
  const version = decoded[0];
  const hash = decoded.slice(1);
  if (version === net.pubKeyHash) {
    return { type: 'p2pkh', version, hash, networkId };
  }
  if (version === net.scriptHash) {
    return { type: 'p2sh', version, hash, networkId };
  }
  throw new Error(`Address prefix ${version} does not match ${net.name}`);
}

export function isValidAddress(address, networkId = 'mainnet') {
  try {
    decodeAddress(address, networkId);
    return true;
  } catch {
    return false;
  }
}

/**
 * Build a P2PKH scriptPubKey: OP_DUP OP_HASH160 <20-byte pkh> OP_EQUALVERIFY OP_CHECKSIG
 */
export function p2pkhScriptFromAddress(address, networkId = 'mainnet') {
  const decoded = decodeAddress(address, networkId);
  if (decoded.type !== 'p2pkh') {
    throw new Error(`Only P2PKH addresses are supported as input/change, got ${decoded.type}`);
  }
  const script = new Uint8Array(25);
  script[0] = 0x76; // OP_DUP
  script[1] = 0xa9; // OP_HASH160
  script[2] = 0x14; // push 20 bytes
  script.set(decoded.hash, 3);
  script[23] = 0x88; // OP_EQUALVERIFY
  script[24] = 0xac; // OP_CHECKSIG
  return script;
}

/**
 * Build a standard output scriptPubKey from a P2PKH or P2SH address.
 */
export function scriptPubKeyFromAddress(address, networkId = 'mainnet') {
  const decoded = decodeAddress(address, networkId);
  if (decoded.type === 'p2pkh') {
    const script = new Uint8Array(25);
    script[0] = 0x76; // OP_DUP
    script[1] = 0xa9; // OP_HASH160
    script[2] = 0x14; // push 20 bytes
    script.set(decoded.hash, 3);
    script[23] = 0x88; // OP_EQUALVERIFY
    script[24] = 0xac; // OP_CHECKSIG
    return script;
  }
  // P2SH: OP_HASH160 <20-byte sh> OP_EQUAL
  const script = new Uint8Array(23);
  script[0] = 0xa9; // OP_HASH160
  script[1] = 0x14; // push 20 bytes
  script.set(decoded.hash, 2);
  script[22] = 0x87; // OP_EQUAL
  return script;
}

/**
 * Derive a KotaX keypair from a BIP39 mnemonic.
 */
export function deriveFromMnemonic(mnemonic, { networkId = 'mainnet', index = 0, change = 0, passphrase = '' } = {}) {
  const normalized = mnemonic.trim().replace(/\s+/g, ' ');
  if (!isValidMnemonic(normalized)) {
    throw new Error('Invalid BIP39 mnemonic');
  }
  const seed = mnemonicToSeedSync(normalized, passphrase);
  const root = HDKey.fromMasterSeed(seed);
  const path = getDerivationPath(networkId, index, change);
  const child = root.derive(path);
  if (!child.privateKey || !child.publicKey) {
    throw new Error(`Failed to derive key at path ${path}`);
  }
  return {
    source: 'mnemonic',
    networkId,
    path,
    privateKey: child.privateKey,
    publicKey: child.publicKey,
    privateKeyHex: bytesToHex(child.privateKey),
    publicKeyHex: bytesToHex(child.publicKey),
    address: pubKeyToAddress(child.publicKey, networkId),
    wif: privateKeyToWif(child.privateKey, networkId, true),
    compressed: true,
  };
}

/**
 * Import a KotaX keypair from a WIF string.
 */
export function importFromWif(wif, networkId = 'mainnet') {
  const { privateKey, compressed } = wifToPrivateKey(wif, networkId);
  const publicKey = secp.getPublicKey(privateKey, compressed);
  return {
    source: 'wif',
    networkId,
    path: null,
    privateKey,
    publicKey,
    privateKeyHex: bytesToHex(privateKey),
    publicKeyHex: bytesToHex(publicKey),
    address: pubKeyToAddress(publicKey, networkId),
    wif: privateKeyToWif(privateKey, networkId, compressed),
    compressed,
  };
}

/**
 * Generate a random single keypair (non-HD).
 */
export function createRandomKey(networkId = 'mainnet') {
  const privateKey = secp.utils.randomPrivateKey();
  const publicKey = secp.getPublicKey(privateKey, true);
  return {
    source: 'random',
    networkId,
    path: null,
    privateKey,
    publicKey,
    privateKeyHex: bytesToHex(privateKey),
    publicKeyHex: bytesToHex(publicKey),
    address: pubKeyToAddress(publicKey, networkId),
    wif: privateKeyToWif(privateKey, networkId, true),
    compressed: true,
  };
}

export { bytesToHex, hexToBytes };
