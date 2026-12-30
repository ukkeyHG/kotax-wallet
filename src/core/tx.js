import * as secp from '@noble/secp256k1';
import { sha256 } from '@noble/hashes/sha256';
import { hmac } from '@noble/hashes/hmac';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import {
  doubleSha256,
  p2pkhScriptFromAddress,
  scriptPubKeyFromAddress,
} from './keys.js';
import { COIN, getNetwork } from './network.js';

// Enable synchronous signing in @noble/secp256k1 v2 (works identically in Node & browsers)
if (!secp.etc.hmacSha256Sync) {
  secp.etc.hmacSha256Sync = (key, ...msgs) => hmac(sha256, key, secp.etc.concatBytes(...msgs));
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function uint32LE(n) {
  const buf = new Uint8Array(4);
  const view = new DataView(buf.buffer);
  view.setUint32(0, n >>> 0, true);
  return buf;
}

function uint64LE(big) {
  const value = BigInt(big);
  const buf = new Uint8Array(8);
  const view = new DataView(buf.buffer);
  view.setBigUint64(0, value, true);
  return buf;
}

function encodeVarInt(n) {
  if (n < 0xfd) {
    return new Uint8Array([n]);
  }
  if (n <= 0xffff) {
    const buf = new Uint8Array(3);
    buf[0] = 0xfd;
    new DataView(buf.buffer).setUint16(1, n, true);
    return buf;
  }
  if (n <= 0xffffffff) {
    const buf = new Uint8Array(5);
    buf[0] = 0xfe;
    new DataView(buf.buffer).setUint32(1, n, true);
    return buf;
  }
  const buf = new Uint8Array(9);
  buf[0] = 0xff;
  new DataView(buf.buffer).setBigUint64(1, BigInt(n), true);
  return buf;
}

function pushData(data) {
  if (data.length < 0x4c) {
    return concatBytes(new Uint8Array([data.length]), data);
  }
  if (data.length <= 0xff) {
    return concatBytes(new Uint8Array([0x4c, data.length]), data);
  }
  const len = new Uint8Array(2);
  new DataView(len.buffer).setUint16(0, data.length, true);
  return concatBytes(new Uint8Array([0x4d]), len, data);
}

function reverseBytes(bytes) {
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[bytes.length - 1 - i];
  }
  return out;
}

/**
 * Estimate P2PKH legacy transaction size in bytes.
 * 10 overhead + 148 per P2PKH input + 34 per output.
 */
export function estimateTxSize(numInputs, numOutputs) {
  return 10 + numInputs * 148 + numOutputs * 34;
}

export function estimateFeeSat(numInputs, numOutputs, networkId = 'mainnet', feeRateSatPerByte = null) {
  const net = getNetwork(networkId);
  const rate = feeRateSatPerByte ?? net.defaultFeeRateSatPerByte;
  return Math.max(net.minFeeSat, estimateTxSize(numInputs, numOutputs) * rate);
}

/**
 * Convert a decimal KTXC string or number to integer satoshis safely.
 */
export function ktxcToSat(amount) {
  const str = String(amount).trim();
  if (!/^\d+(\.\d{1,8})?$/.test(str)) {
    throw new Error('Invalid KTXC amount');
  }
  const [whole, frac = ''] = str.split('.');
  const fracPadded = (frac + '00000000').slice(0, 8);
  const sat = BigInt(whole) * BigInt(COIN) + BigInt(fracPadded);
  return sat;
}

export function satToKtxc(sat) {
  const value = BigInt(sat);
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  const whole = abs / BigInt(COIN);
  const frac = (abs % BigInt(COIN)).toString().padStart(8, '0').replace(/0+$/, '');
  return sign + whole.toString() + (frac ? '.' + frac : '');
}

/**
 * Determine whether a single UTXO is spendable.
 * - If confirmations is omitted (e.g. offline tests), treat as spendable.
 * - If coinbase === false (regular tx / change output), allow after minRegularConfirmations (default: 1).
 * - If coinbase === true or unknown (legacy API fallback), require coinbaseMaturity (101).
 */
export function isUtxoSpendable(utxo, networkId = 'mainnet', { minRegularConfirmations = 1 } = {}) {
  if (utxo.confirmations == null) return true;
  const net = getNetwork(networkId);
  const conf = Number(utxo.confirmations);
  if (utxo.coinbase === false) {
    return conf >= minRegularConfirmations;
  }
  return conf >= net.coinbaseMaturity;
}

/**
 * Split UTXOs into spendable and immature/unconfirmed.
 */
export function partitionUtxosByMaturity(utxos, networkId = 'mainnet', options = {}) {
  const spendable = [];
  const immature = [];

  for (const u of utxos || []) {
    if (isUtxoSpendable(u, networkId, options)) {
      spendable.push(u);
    } else {
      immature.push(u);
    }
  }

  return { spendable, immature };
}

/**
 * Select UTXOs (largest-first / simple greedy) for a target amount + fee.
 * Each UTXO must have: { txid, vout (or outputIndex), satoshis }
 */
export function selectUtxos(utxos, targetSat, networkId = 'mainnet', feeRateSatPerByte = null) {
  const net = getNetwork(networkId);
  const target = BigInt(targetSat);
  if (target <= 0n) {
    throw new Error('Send amount must be greater than 0');
  }

  // Exclude immature UTXOs (confirmations < coinbaseMaturity) when confirmations info is present
  const { spendable } = partitionUtxosByMaturity(utxos, networkId);

  // Filter valid positive UTXOs and sort largest first to minimize input count & fee
  const sorted = spendable
    .map((u) => ({
      txid: u.txid,
      vout: u.vout ?? u.outputIndex,
      satoshis: BigInt(u.satoshis),
      script: u.script || null,
    }))
    .filter((u) => u.satoshis > 0n && typeof u.txid === 'string' && u.txid.length === 64 && Number.isInteger(u.vout))
    .sort((a, b) => (b.satoshis > a.satoshis ? 1 : b.satoshis < a.satoshis ? -1 : 0));

  const selected = [];
  let totalIn = 0n;

  for (const utxo of sorted) {
    selected.push(utxo);
    totalIn += utxo.satoshis;

    const feeWithChange = BigInt(estimateFeeSat(selected.length, 2, networkId, feeRateSatPerByte));
    if (totalIn >= target + feeWithChange) {
      const change = totalIn - target - feeWithChange;
      if (change >= BigInt(net.dustLimitSat)) {
        return { selected, totalIn, fee: feeWithChange, change };
      }
      // Change is dust -> fold dust into fee (1 output total)
      const feeNoChange = totalIn - target;
      return { selected, totalIn, fee: feeNoChange, change: 0n };
    }

    // Check exact fit without change output
    const feeNoChange = BigInt(estimateFeeSat(selected.length, 1, networkId, feeRateSatPerByte));
    if (totalIn >= target + feeNoChange) {
      return { selected, totalIn, fee: totalIn - target, change: 0n };
    }
  }

  const minNeeded = target + BigInt(estimateFeeSat(Math.max(1, selected.length), 2, networkId, feeRateSatPerByte));
  throw new Error(`Insufficient funds: have ${satToKtxc(totalIn)} ${net.ticker}, need ~${satToKtxc(minNeeded)} ${net.ticker}`);
}

function serializeTx({ version = 2, inputs, outputs, locktime = 0 }) {
  const parts = [uint32LE(version), encodeVarInt(inputs.length)];
  for (const inp of inputs) {
    const txidLE = reverseBytes(hexToBytes(inp.txid));
    parts.push(
      txidLE,
      uint32LE(inp.vout),
      encodeVarInt(inp.scriptSig.length),
      inp.scriptSig,
      uint32LE(inp.sequence ?? 0xffffffff)
    );
  }
  parts.push(encodeVarInt(outputs.length));
  for (const out of outputs) {
    parts.push(
      uint64LE(out.satoshis),
      encodeVarInt(out.scriptPubKey.length),
      out.scriptPubKey
    );
  }
  parts.push(uint32LE(locktime));
  return concatBytes(...parts);
}

function bigintToDerInt(n) {
  let hex = n.toString(16);
  if (hex.length % 2 !== 0) hex = '0' + hex;
  let bytes = hexToBytes(hex);
  // Strip leading zero bytes unless needed to keep sign bit positive
  let start = 0;
  while (start < bytes.length - 1 && bytes[start] === 0) start++;
  bytes = bytes.slice(start);
  if (bytes[0] & 0x80) {
    bytes = concatBytes(new Uint8Array([0x00]), bytes);
  }
  return concatBytes(new Uint8Array([0x02, bytes.length]), bytes);
}

/**
 * Encode ECDSA (r, s) as strict BIP66 canonical DER bytes.
 */
function encodeDerSignature(r, s) {
  const derR = bigintToDerInt(r);
  const derS = bigintToDerInt(s);
  return concatBytes(new Uint8Array([0x30, derR.length + derS.length]), derR, derS);
}

/**
 * Build and sign a standard P2PKH transaction (SIGHASH_ALL = 0x01).
 * Works with a single keypair controlling all selected UTXOs.
 */
export function buildAndSignP2pkhTx({
  utxos,
  toAddress,
  amountSat,
  changeAddress,
  privateKey,
  publicKey,
  networkId = 'mainnet',
  feeRateSatPerByte = null,
}) {
  const targetSat = BigInt(amountSat);
  const { selected, totalIn, fee, change } = selectUtxos(utxos, targetSat, networkId, feeRateSatPerByte);

  const outputs = [
    {
      address: toAddress,
      satoshis: targetSat,
      scriptPubKey: scriptPubKeyFromAddress(toAddress, networkId),
    },
  ];
  if (change > 0n) {
    outputs.push({
      address: changeAddress,
      satoshis: change,
      scriptPubKey: scriptPubKeyFromAddress(changeAddress, networkId),
    });
  }

  const prevScriptPubKey = p2pkhScriptFromAddress(changeAddress, networkId);
  const SIGHASH_ALL = 0x01;
  const signedInputs = [];

  for (let i = 0; i < selected.length; i++) {
    const signingInputs = selected.map((u, idx) => ({
      txid: u.txid,
      vout: u.vout,
      scriptSig: idx === i ? (u.script ? hexToBytes(u.script) : prevScriptPubKey) : new Uint8Array(0),
      sequence: 0xffffffff,
    }));

    const preimage = concatBytes(
      serializeTx({ version: 2, inputs: signingInputs, outputs, locktime: 0 }),
      uint32LE(SIGHASH_ALL)
    );
    const sighash = doubleSha256(preimage);

    const sig = secp.sign(sighash, privateKey, { lowS: true });
    const derSig = encodeDerSignature(sig.r, sig.s);
    const sigWithHashType = concatBytes(derSig, new Uint8Array([SIGHASH_ALL]));

    const scriptSig = concatBytes(pushData(sigWithHashType), pushData(publicKey));
    signedInputs.push({
      txid: selected[i].txid,
      vout: selected[i].vout,
      scriptSig,
      sequence: 0xffffffff,
    });
  }

  const rawBytes = serializeTx({ version: 2, inputs: signedInputs, outputs, locktime: 0 });
  const txid = bytesToHex(reverseBytes(doubleSha256(rawBytes)));

  return {
    hex: bytesToHex(rawBytes),
    txid,
    sizeBytes: rawBytes.length,
    totalInSat: totalIn,
    amountSat: targetSat,
    feeSat: fee,
    changeSat: change,
    inputs: selected,
    outputs: outputs.map((o) => ({ address: o.address, satoshis: o.satoshis })),
  };
}
