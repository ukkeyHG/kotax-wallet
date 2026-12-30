/**
 * Browser-local encrypted wallet vault using Web Crypto API (PBKDF2 + AES-256-GCM).
 * Secrets are NEVER sent to any server.
 */
const STORAGE_KEY = 'kotax_pwa_wallet_vault_v1';
const PBKDF2_ITERATIONS = 150_000;

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(password, salt, iterations = PBKDF2_ITERATIONS) {
  const iter = Number.isInteger(iterations) && iterations > 0 ? iterations : PBKDF2_ITERATIONS;
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: iter,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function hasSavedVault() {
  return !!localStorage.getItem(STORAGE_KEY);
}

export function clearVault() {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Encrypt and store { source, secret, networkId, address } in localStorage.
 */
export async function saveEncryptedVault(payload, password) {
  if (!password || password.length < 6) {
    throw new Error('パスフレーズは6文字以上で設定してください。');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = Number.isInteger(record.iter) && record.iter > 0
    ? record.iter
    : PBKDF2_ITERATIONS;
  const key = await deriveKey(password, salt, iterations);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  const record = {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipher)),
    address: payload.address,
    networkId: payload.networkId,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  return record;
}

export function getSavedVaultMeta() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return {
      address: parsed.address || null,
      networkId: parsed.networkId || 'mainnet',
    };
  } catch {
    return null;
  }
}

export async function unlockEncryptedVault(password) {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    throw new Error('保存されたウォレットがありません。');
  }
  const record = JSON.parse(raw);
  const salt = base64ToBytes(record.salt);
  const iv = base64ToBytes(record.iv);
  const ct = base64ToBytes(record.ct);
  const iterations = Number.isInteger(record.iter) && record.iter > 0
    ? record.iter
    : PBKDF2_ITERATIONS;
  const key = await deriveKey(password, salt, iterations);

  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {
    throw new Error('パスフレーズが正しくありません。');
  }
}
