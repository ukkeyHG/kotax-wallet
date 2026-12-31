/**
 * Lightweight JA / EN i18n helper matching kotaxd.ukkey3.space behavior:
 * - Storage key: 'kotax_lang'
 * - Auto-detect browser language when unset
 */
const LANG_KEY = 'kotax_lang';

const MESSAGES = {
  ja: {
    setup_title: 'ウォレットを作成 / 復元',
    setup_hint: '秘密鍵・ニーモニックはこの端末のブラウザ内のみで処理され、サーバーへ一切送信されません。',
    tab_create: '新規作成',
    tab_mnemonic: 'ニーモニック復元',
    tab_wif: 'WIF インポート',
    btn_generate_mnemonic: '12ワードのニーモニックを生成',
    btn_copy_mnemonic: 'ニーモニックをコピー',
    ph_generated_mnemonic: '生成されたニーモニックがここに表示されます',
    warn_backup_mnemonic: '⚠️ この12ワードは必ず紙等に控えて保管してください。紛失すると資産を復元できません。',
    label_import_mnemonic: 'BIP39 ニーモニック（12 / 24 ワード）',
    label_import_wif: 'WIF 秘密鍵（KotaX Mainnet）',
    label_setup_password: 'ローカル暗号化パスフレーズ（6文字以上）',
    ph_setup_password: 'AES-256-GCM でブラウザ保存',
    btn_save_wallet: '暗号化して保存して開始',

    unlock_title: 'ウォレットをロック解除',
    unlock_saved_addr: '保存アドレス:',
    label_unlock_password: 'パスフレーズ',
    ph_unlock_password: 'パスフレーズを入力',
    btn_unlock: 'ロック解除',
    btn_reset_vault: 'データ消去',

    label_receive_addr: '受取アドレス (KTXC)',
    btn_lock: 'ロック',
    btn_copy: 'コピー',
    btn_qr: 'QR',
    qr_receive_hint: 'このアドレスの受取用 QR コード（端末内生成）',
    label_available_balance: '利用可能残高',
    btn_refresh: '残高・UTXO 更新',
    btn_explorer: 'Explorer で見る',

    send_title: '送金 (P2PKH ローカル署名)',
    label_send_to: '送金先アドレス（K... / L...）',
    btn_scan_qr: 'QR読取',
    qr_scan_prompt: 'カメラに QR コードを映してください',
    btn_close: '閉じる',
    label_send_amount: '送金額 (KTXC)',
    btn_build_tx: '署名して確認',
    btn_broadcast_tx: 'ブロードキャスト',

    utxo_title: 'UTXO 一覧',
    utxo_not_fetched: 'まだ取得していません。',
    utxo_none: 'UTXO はありません。',
    utxo_api_waiting: 'API 接続待ちです（ukkey3-explorer への /api/utxos 反映後に利用可能になります）。',
    utxo_badge_unconfirmed: ' [未確認]',
    utxo_badge_immature: ' [未成熟]',
    utxo_more: 'ほか {count} 件（新しい順に表示中）',

    settings_title: '設定・バックアップ',
    label_api_base: 'API ベース URL（ukkey3-explorer）',
    btn_save_api: 'API URL 保存',
    btn_reveal_secret: '秘密情報を表示',
    btn_copy_wif: 'WIF をコピー',

    msg_mnemonic_copied: 'ニーモニックをクリップボードにコピーしました。',
    msg_copy_failed: 'コピーに失敗しました。手動で選択してください。',
    msg_addr_copied: 'アドレスをコピーしました。',
    msg_wif_copied: 'WIF（プライベートキー）をコピーしました。',
    msg_api_saved: 'API URL を保存しました。',
    msg_api_invalid: '有効な URL を入力してください。',
    msg_utxo_loading: 'UTXO を取得中...',
    msg_utxo_updated: '更新完了 ({time})',
    msg_utxo_error: '取得エラー: {error}',
    msg_balance_meta: '送金可能UTXO: {spendable}件{immature} / 最新ブロック: {height}',
    msg_balance_immature: ' / 未確認・未成熟: {amount} KTXC ({count}件)',

    msg_confirm_reset: '保存されている暗号化ウォレットを削除します。バックアップは手元にありますか？',
    err_generate_first: '先にニーモニックを生成してください。',
    err_invalid_mnemonic: '有効な BIP39 ニーモニックを入力してください。',
    err_invalid_to_addr: '送金先アドレスが不正です（KotaX Mainnet）。',
    err_no_utxos: '利用可能な UTXO がありません。先に更新してください。',
    err_broadcast_failed: 'ブロードキャスト失敗: {error}',
    err_qr_unsupported: 'このブラウザはカメラ QR 読取に対応していません。',
    err_qr_camera: 'カメラを起動できませんでした: {error}',
    err_qr_gen: 'QR 生成エラー: {error}',
    msg_qr_starting: 'カメラを起動中...',
    msg_qr_not_kotax: 'KotaX のアドレスではない QR です。別の QR を映してください。',
    msg_qr_scanned: 'QR を読み取りました: {address}',
    msg_tx_sent: '送信完了！ TXID: {txid}',

    preview_tx: 'TXID: {txid}\n送金額: {amount} KTXC\n手数料: {fee} KTXC ({size} bytes)\nお釣り: {change} KTXC\n入力数: {inputs}',
    secret_source: 'ソース: {source}',
    secret_path: '導出パス: {path}',
    secret_wif: 'WIF: {wif}',
    secret_mnemonic: 'ニーモニック:\n{mnemonic}',

    err_password_short: 'パスフレーズは6文字以上で設定してください。',
    err_no_vault: '保存されたウォレットがありません。',
    err_wrong_password: 'パスフレーズが正しくありません。',
  },
  en: {
    setup_title: 'Create / Restore Wallet',
    setup_hint: 'Your private key and mnemonic are processed strictly inside this browser and are never sent to any server.',
    tab_create: 'Create New',
    tab_mnemonic: 'Mnemonic',
    tab_wif: 'Import WIF',
    btn_generate_mnemonic: 'Generate 12-word Mnemonic',
    btn_copy_mnemonic: 'Copy Mnemonic',
    ph_generated_mnemonic: 'Your generated mnemonic will appear here',
    warn_backup_mnemonic: '⚠️ Write down these 12 words offline. If you lose them, your funds cannot be recovered.',
    label_import_mnemonic: 'BIP39 Mnemonic (12 / 24 words)',
    label_import_wif: 'WIF Private Key (KotaX Mainnet)',
    label_setup_password: 'Local Encryption Passphrase (min. 6 chars)',
    ph_setup_password: 'Encrypted in browser via AES-256-GCM',
    btn_save_wallet: 'Encrypt, Save & Start',

    unlock_title: 'Unlock Wallet',
    unlock_saved_addr: 'Saved address:',
    label_unlock_password: 'Passphrase',
    ph_unlock_password: 'Enter passphrase',
    btn_unlock: 'Unlock',
    btn_reset_vault: 'Erase Data',

    label_receive_addr: 'Receive Address (KTXC)',
    btn_lock: 'Lock',
    btn_copy: 'Copy',
    btn_qr: 'QR',
    qr_receive_hint: 'Receive QR code for this address (generated locally)',
    label_available_balance: 'Available Balance',
    btn_refresh: 'Refresh Balance / UTXOs',
    btn_explorer: 'View in Explorer',

    send_title: 'Send (Local P2PKH Signing)',
    label_send_to: 'Recipient Address (K... / L...)',
    btn_scan_qr: 'Scan QR',
    qr_scan_prompt: 'Point your camera at a QR code',
    btn_close: 'Close',
    label_send_amount: 'Amount (KTXC)',
    btn_build_tx: 'Sign & Preview',
    btn_broadcast_tx: 'Broadcast',

    utxo_title: 'UTXO List',
    utxo_not_fetched: 'Not fetched yet.',
    utxo_none: 'No UTXOs found.',
    utxo_api_waiting: 'Waiting for API connection (/api/utxos).',
    utxo_badge_unconfirmed: ' [Unconfirmed]',
    utxo_badge_immature: ' [Immature]',
    utxo_more: '...and {count} more (newest first)',

    settings_title: 'Settings & Backup',
    label_api_base: 'API Base URL (ukkey3-explorer)',
    btn_save_api: 'Save API URL',
    btn_reveal_secret: 'Show Secret Info',
    btn_copy_wif: 'Copy WIF',

    msg_mnemonic_copied: 'Mnemonic copied to clipboard.',
    msg_copy_failed: 'Copy failed. Please select and copy manually.',
    msg_addr_copied: 'Address copied to clipboard.',
    msg_wif_copied: 'WIF (private key) copied to clipboard.',
    msg_api_saved: 'API URL saved.',
    msg_api_invalid: 'Please enter a valid http(s) URL.',
    msg_utxo_loading: 'Fetching UTXOs...',
    msg_utxo_updated: 'Updated ({time})',
    msg_utxo_error: 'Fetch error: {error}',
    msg_balance_meta: 'Spendable UTXOs: {spendable}{immature} / Block Height: {height}',
    msg_balance_immature: ' / Unconfirmed or Immature: {amount} KTXC ({count})',

    msg_confirm_reset: 'Erase the saved encrypted wallet from this browser? Make sure you have a backup.',
    err_generate_first: 'Please generate a mnemonic first.',
    err_invalid_mnemonic: 'Please enter a valid BIP39 mnemonic.',
    err_invalid_to_addr: 'Invalid recipient address (KotaX Mainnet).',
    err_no_utxos: 'No spendable UTXOs available. Please refresh first.',
    err_broadcast_failed: 'Broadcast failed: {error}',
    err_qr_unsupported: 'This browser does not support camera QR scanning.',
    err_qr_camera: 'Failed to start camera: {error}',
    err_qr_gen: 'QR generation error: {error}',
    msg_qr_starting: 'Starting camera...',
    msg_qr_not_kotax: 'This QR is not a KotaX address. Try another QR code.',
    msg_qr_scanned: 'QR scanned: {address}',
    msg_tx_sent: 'Sent! TXID: {txid}',

    preview_tx: 'TXID: {txid}\nAmount: {amount} KTXC\nFee: {fee} KTXC ({size} bytes)\nChange: {change} KTXC\nInputs: {inputs}',
    secret_source: 'Source: {source}',
    secret_path: 'Derivation Path: {path}',
    secret_wif: 'WIF: {wif}',
    secret_mnemonic: 'Mnemonic:\n{mnemonic}',

    err_password_short: 'Passphrase must be at least 6 characters.',
    err_no_vault: 'No saved wallet found.',
    err_wrong_password: 'Incorrect passphrase.',
  },
};

let currentLang = detectInitialLang();

function detectInitialLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'ja' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  const nav = (typeof navigator !== 'undefined' && navigator.language) ? navigator.language.toLowerCase() : '';
  return nav.startsWith('ja') ? 'ja' : 'en';
}

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  const next = lang === 'en' ? 'en' : 'ja';
  currentLang = next;
  document.documentElement.setAttribute('data-lang', next);
  document.documentElement.setAttribute('lang', next);
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    // ignore storage errors
  }
  document.querySelectorAll('[data-set-lang]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-set-lang') === next);
  });
  applyTranslations();
  return next;
}

export function t(key, params = {}) {
  const table = MESSAGES[currentLang] || MESSAGES.ja;
  const fallback = MESSAGES.ja[key] ?? key;
  let str = table[key] ?? fallback;
  for (const [k, v] of Object.entries(params)) {
    str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}

export function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
  });
}
