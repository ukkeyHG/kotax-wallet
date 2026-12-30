import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  createMnemonic,
  deriveFromMnemonic,
  importFromWif,
  isValidAddress,
  isValidMnemonic,
} from './core/keys.js';
import {
  buildAndSignP2pkhTx,
  ktxcToSat,
  partitionUtxosByMaturity,
  satToKtxc,
} from './core/tx.js';
import { getNetwork } from './core/network.js';
import {
  clearVault,
  getSavedVaultMeta,
  hasSavedVault,
  saveEncryptedVault,
  unlockEncryptedVault,
} from './core/storage.js';

const API_BASE_KEY = 'kotax_pwa_wallet_api_base';
const DEFAULT_API_BASE = 'https://explorer.ukkey3.space/kotax';
const NETWORK_ID = 'mainnet';

let activeTab = 'create';
let activeWallet = null; // { source, secret, address, privateKey, publicKey, wif, path }
let currentUtxos = [];
let pendingTx = null;
let qrStream = null;
let qrRafId = null;
const qrOffscreenCanvas = document.createElement('canvas');
const qrOffscreenCtx = qrOffscreenCanvas.getContext('2d', { willReadFrequently: true });

const $ = (id) => document.getElementById(id);

function getApiBase() {
  return (localStorage.getItem(API_BASE_KEY) || DEFAULT_API_BASE).replace(/\/+$/, '');
}

function showView(viewId) {
  for (const id of ['view-setup', 'view-unlock', 'view-wallet']) {
    $(id).classList.toggle('hidden', id !== viewId);
  }
}

function setText(id, text) {
  $(id).textContent = text;
}

function stopQrScanner() {
  if (qrRafId != null) {
    cancelAnimationFrame(qrRafId);
    qrRafId = null;
  }
  if (qrStream) {
    qrStream.getTracks().forEach((t) => t.stop());
    qrStream = null;
  }
  const video = $('qr-video');
  if (video) video.srcObject = null;
  const box = $('qr-scanner-box');
  if (box) box.classList.add('hidden');
}

function parsePaymentQr(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;

  // Support URI format such as kotax:K... or dash:K...?amount=1.23
  const uriMatch = text.match(/^[a-zA-Z]+:([1-9A-HJ-NP-Za-km-z]{26,36})(?:\?(.*))?$/);
  if (uriMatch) {
    const address = uriMatch[1];
    let amount = null;
    if (uriMatch[2]) {
      const params = new URLSearchParams(uriMatch[2]);
      const amt = params.get('amount');
      if (amt && /^\d+(\.\d{1,8})?$/.test(amt)) amount = amt;
    }
    return { address, amount };
  }

  return { address: text, amount: null };
}

async function startQrScanner() {
  setText('send-error', '');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setText('send-error', 'このブラウザはカメラ QR 読取に対応していません。');
    return;
  }

  stopQrScanner();
  $('qr-scanner-box').classList.remove('hidden');
  setText('qr-scan-status', 'カメラを起動中...');

  try {
    qrStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    const video = $('qr-video');
    video.srcObject = qrStream;
    await video.play();
    setText('qr-scan-status', 'カメラに QR コードを映してください');

    const scanFrame = () => {
      if (!qrStream) return;
      if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0 && video.videoHeight > 0) {
        qrOffscreenCanvas.width = video.videoWidth;
        qrOffscreenCanvas.height = video.videoHeight;
        qrOffscreenCtx.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
        const imageData = qrOffscreenCtx.getImageData(0, 0, video.videoWidth, video.videoHeight);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });
        if (code && code.data) {
          const parsed = parsePaymentQr(code.data);
          if (parsed && isValidAddress(parsed.address, NETWORK_ID)) {
            $('send-to').value = parsed.address;
            if (parsed.amount) $('send-amount').value = parsed.amount;
            setText('send-success', `QR を読み取りました: ${parsed.address}`);
            stopQrScanner();
            return;
          }
          setText('qr-scan-status', 'KotaX のアドレスではない QR です。別の QR を映してください。');
        }
      }
      qrRafId = requestAnimationFrame(scanFrame);
    };
    qrRafId = requestAnimationFrame(scanFrame);
  } catch (err) {
    stopQrScanner();
    setText('send-error', `カメラを起動できませんでした: ${err.message}`);
  }
}

function renderWalletView() {
  stopQrScanner();
  showView('view-wallet');
  setText('wallet-address', activeWallet.address);
  $('api-base').value = getApiBase();
  $('link-explorer').href = `${getApiBase()}/address/${activeWallet.address}`;
  $('receive-qr-box').classList.add('hidden');
  $('secret-box').classList.add('hidden');
  $('secret-actions').classList.add('hidden');
  $('secret-box').textContent = '';
  pendingTx = null;
  $('btn-broadcast-tx').disabled = true;
  $('tx-preview').classList.add('hidden');
  setText('send-error', '');
  setText('send-success', '');
}

async function refreshUtxos() {
  if (!activeWallet) return;
  const apiBase = getApiBase();
  const net = getNetwork(NETWORK_ID);
  setText('wallet-status', 'UTXO を取得中...');
  try {
    const res = await fetch(`${apiBase}/api/utxos/${encodeURIComponent(activeWallet.address)}`);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    currentUtxos = Array.isArray(data.utxos) ? data.utxos : [];

    const { spendable, immature } = partitionUtxosByMaturity(currentUtxos, NETWORK_ID);
    const spendableSat = spendable.reduce((sum, u) => sum + BigInt(u.satoshis || 0), 0n);
    const immatureSat = immature.reduce((sum, u) => sum + BigInt(u.satoshis || 0), 0n);

    setText('balance-ktxc', satToKtxc(spendableSat));
    const immatureText = immature.length > 0
      ? ` / 未確認・未成熟(${net.coinbaseMaturity}確認未満): ${satToKtxc(immatureSat)} KTXC (${immature.length}件)`
      : '';
    setText(
      'balance-meta',
      `送金可能UTXO: ${spendable.length}件${immatureText} / 最新ブロック: ${data.blockHeight ?? '-'}`
    );
    renderUtxoList(currentUtxos);
    setText('wallet-status', `更新完了 (${new Date().toLocaleTimeString()})`);
  } catch (err) {
    setText('wallet-status', `取得エラー: ${err.message}`);
    $('utxo-list').textContent = 'API 接続待ちです（ukkey3-explorer への /api/utxos 反映後に利用可能になります）。';
  }
}

function renderUtxoList(utxos) {
  const container = $('utxo-list');
  const net = getNetwork(NETWORK_ID);
  container.innerHTML = '';
  if (!utxos.length) {
    container.textContent = 'UTXO はありません。';
    return;
  }
  const sorted = [...utxos].sort((a, b) => (a.confirmations ?? 0) - (b.confirmations ?? 0));
  const limit = 20;
  for (const u of sorted.slice(0, limit)) {
    const isImmature = u.confirmations != null && Number(u.confirmations) < net.coinbaseMaturity;
    const item = document.createElement('div');
    item.className = isImmature ? 'utxo-item immature' : 'utxo-item';
    const badge = isImmature ? ' [未成熟]' : '';
    item.textContent = `${u.txid.slice(0, 12)}...:${u.vout} | ${satToKtxc(u.satoshis)} KTXC | ${u.confirmations ?? '?'} conf${badge}`;
    container.appendChild(item);
  }
  if (sorted.length > limit) {
    const more = document.createElement('div');
    more.className = 'status-text';
    more.textContent = `ほか ${sorted.length - limit} 件（新しい順に表示中）`;
    container.appendChild(more);
  }
}

function bindEvents() {
  // Setup tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $('tab-create').classList.toggle('hidden', activeTab !== 'create');
      $('tab-mnemonic').classList.toggle('hidden', activeTab !== 'mnemonic');
      $('tab-wif').classList.toggle('hidden', activeTab !== 'wif');
      setText('setup-error', '');
    });
  });

  // Generate mnemonic
  $('btn-generate-mnemonic').addEventListener('click', () => {
    $('create-mnemonic-out').value = createMnemonic(128);
    $('btn-copy-mnemonic').disabled = false;
    setText('create-copy-status', '');
    setText('setup-error', '');
  });

  // Copy generated mnemonic
  $('btn-copy-mnemonic').addEventListener('click', async () => {
    const mnemonic = $('create-mnemonic-out').value.trim();
    if (!mnemonic) return;
    try {
      await navigator.clipboard.writeText(mnemonic);
      setText('create-copy-status', 'ニーモニックをクリップボードにコピーしました。');
    } catch {
      setText('create-copy-status', 'コピーに失敗しました。手動で選択してください。');
    }
  });

  // Save encrypted wallet
  $('btn-save-wallet').addEventListener('click', async () => {
    setText('setup-error', '');
    const password = $('setup-password').value;
    try {
      let derived;
      let secret;
      if (activeTab === 'create') {
        secret = $('create-mnemonic-out').value.trim();
        if (!secret) throw new Error('先にニーモニックを生成してください。');
        derived = deriveFromMnemonic(secret, { networkId: NETWORK_ID, index: 0 });
      } else if (activeTab === 'mnemonic') {
        secret = $('import-mnemonic').value.trim().replace(/\s+/g, ' ');
        if (!isValidMnemonic(secret)) throw new Error('有効な BIP39 ニーモニックを入力してください。');
        derived = deriveFromMnemonic(secret, { networkId: NETWORK_ID, index: 0 });
      } else {
        secret = $('import-wif').value.trim();
        derived = importFromWif(secret, NETWORK_ID);
      }

      await saveEncryptedVault(
        {
          source: derived.source,
          secret,
          networkId: NETWORK_ID,
          address: derived.address,
        },
        password
      );
      activeWallet = { ...derived, secret };
      $('setup-password').value = '';
      renderWalletView();
      refreshUtxos();
    } catch (err) {
      setText('setup-error', err.message);
    }
  });

  // Unlock wallet
  $('btn-unlock').addEventListener('click', async () => {
    setText('unlock-error', '');
    try {
      const payload = await unlockEncryptedVault($('unlock-password').value);
      const derived =
        payload.source === 'wif'
          ? importFromWif(payload.secret, NETWORK_ID)
          : deriveFromMnemonic(payload.secret, { networkId: NETWORK_ID, index: 0 });
      activeWallet = { ...derived, secret: payload.secret };
      $('unlock-password').value = '';
      renderWalletView();
      refreshUtxos();
    } catch (err) {
      setText('unlock-error', err.message);
    }
  });

  // Reset vault
  $('btn-reset-vault').addEventListener('click', () => {
    if (!confirm('保存されている暗号化ウォレットを削除します。バックアップは手元にありますか？')) {
      return;
    }
    clearVault();
    activeWallet = null;
    showView('view-setup');
  });

  // Lock wallet
  $('btn-lock').addEventListener('click', () => {
    stopQrScanner();
    activeWallet = null;
    currentUtxos = [];
    pendingTx = null;
    const meta = getSavedVaultMeta();
    setText('locked-address', meta?.address || '-');
    showView('view-unlock');
  });

  // Copy address
  $('btn-copy-address').addEventListener('click', async () => {
    if (!activeWallet) return;
    try {
      await navigator.clipboard.writeText(activeWallet.address);
      setText('wallet-status', 'アドレスをコピーしました。');
    } catch {
      setText('wallet-status', 'コピーに失敗しました。手動で選択してください。');
    }
  });

  // Toggle receive QR code
  $('btn-toggle-qr').addEventListener('click', async () => {
    if (!activeWallet) return;
    const box = $('receive-qr-box');
    if (!box.classList.contains('hidden')) {
      box.classList.add('hidden');
      return;
    }
    try {
      await QRCode.toCanvas($('receive-qr-canvas'), activeWallet.address, {
        width: 200,
        margin: 2,
      });
      box.classList.remove('hidden');
    } catch (err) {
      setText('wallet-status', `QR 生成エラー: ${err.message}`);
    }
  });

  // QR scanner buttons
  $('btn-scan-qr').addEventListener('click', startQrScanner);
  $('btn-stop-qr').addEventListener('click', stopQrScanner);

  // Refresh UTXOs
  $('btn-refresh').addEventListener('click', refreshUtxos);

  // Build & sign tx
  $('btn-build-tx').addEventListener('click', () => {
    setText('send-error', '');
    setText('send-success', '');
    pendingTx = null;
    $('btn-broadcast-tx').disabled = true;
    $('tx-preview').classList.add('hidden');

    try {
      const toAddress = $('send-to').value.trim();
      const amountStr = $('send-amount').value.trim();
      if (!isValidAddress(toAddress, NETWORK_ID)) {
        throw new Error('送金先アドレスが不正です（KotaX Mainnet）。');
      }
      if (!currentUtxos.length) {
        throw new Error('利用可能な UTXO がありません。先に更新してください。');
      }
      const amountSat = ktxcToSat(amountStr);
      const built = buildAndSignP2pkhTx({
        utxos: currentUtxos,
        toAddress,
        amountSat,
        changeAddress: activeWallet.address,
        privateKey: activeWallet.privateKey,
        publicKey: activeWallet.publicKey,
        networkId: NETWORK_ID,
      });

      pendingTx = built;
      $('btn-broadcast-tx').disabled = false;
      $('tx-preview').classList.remove('hidden');
      $('tx-preview').textContent =
        `TXID: ${built.txid}\n` +
        `送金額: ${satToKtxc(built.amountSat)} KTXC\n` +
        `手数料: ${satToKtxc(built.feeSat)} KTXC (${built.sizeBytes} bytes)\n` +
        `お釣り: ${satToKtxc(built.changeSat)} KTXC\n` +
        `入力数: ${built.inputs.length}`;
    } catch (err) {
      setText('send-error', err.message);
    }
  });

  // Broadcast signed raw tx
  $('btn-broadcast-tx').addEventListener('click', async () => {
    if (!pendingTx) return;
    setText('send-error', '');
    setText('send-success', '');
    $('btn-broadcast-tx').disabled = true;

    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/broadcast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hex: pendingTx.hex }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.txid) {
        throw new Error(body.detail || body.error || `HTTP ${res.status}`);
      }
      setText('send-success', `送信完了！ TXID: ${body.txid}`);
      pendingTx = null;
      refreshUtxos();
    } catch (err) {
      setText('send-error', `ブロードキャスト失敗: ${err.message}`);
      $('btn-broadcast-tx').disabled = false;
    }
  });

  // Save API URL
  $('btn-save-api').addEventListener('click', () => {
    const val = $('api-base').value.trim().replace(/\/+$/, '');
    if (!val.startsWith('http://') && !val.startsWith('https://')) {
      setText('wallet-status', '有効な URL を入力してください。');
      return;
    }
    localStorage.setItem(API_BASE_KEY, val);
    $('link-explorer').href = `${val}/address/${activeWallet.address}`;
    setText('wallet-status', 'API URL を保存しました。');
  });

  // Reveal backup secret
  $('btn-reveal-secret').addEventListener('click', () => {
    if (!activeWallet) return;
    const box = $('secret-box');
    const actions = $('secret-actions');
    if (!box.classList.contains('hidden')) {
      box.classList.add('hidden');
      actions.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.textContent =
      `ソース: ${activeWallet.source}\n` +
      (activeWallet.path ? `導出パス: ${activeWallet.path}\n` : '') +
      `WIF: ${activeWallet.wif}\n` +
      (activeWallet.source === 'mnemonic' ? `ニーモニック:\n${activeWallet.secret}` : '');
    box.classList.remove('hidden');
    actions.classList.remove('hidden');
    $('btn-copy-backup-mnemonic').classList.toggle('hidden', activeWallet.source !== 'mnemonic');
  });

  // Copy WIF
  $('btn-copy-wif').addEventListener('click', async () => {
    if (!activeWallet) return;
    try {
      await navigator.clipboard.writeText(activeWallet.wif);
      setText('wallet-status', 'WIF（プライベートキー）をコピーしました。');
    } catch {
      setText('wallet-status', 'コピーに失敗しました。手動で選択してください。');
    }
  });

  // Copy backup mnemonic
  $('btn-copy-backup-mnemonic').addEventListener('click', async () => {
    if (!activeWallet || activeWallet.source !== 'mnemonic') return;
    try {
      await navigator.clipboard.writeText(activeWallet.secret);
      setText('wallet-status', 'ニーモニックをコピーしました。');
    } catch {
      setText('wallet-status', 'コピーに失敗しました。手動で選択してください。');
    }
  });
}

function init() {
  const versionEl = $('app-version');
  if (versionEl && typeof __APP_VERSION__ !== 'undefined') {
    versionEl.textContent = `v${__APP_VERSION__}`;
  }
  bindEvents();
  if (hasSavedVault()) {
    const meta = getSavedVaultMeta();
    setText('locked-address', meta?.address || '-');
    showView('view-unlock');
  } else {
    showView('view-setup');
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

init();
