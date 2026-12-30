import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createMnemonic,
  deriveFromMnemonic,
  importFromWif,
  isValidAddress,
} from '../src/core/keys.js';

const BIN_DIR = 'D:\\01_Projects\\KotaX-Core\\bin\\kotax-win64';
const KOTAXD = path.join(BIN_DIR, 'kotaxd.exe');
const KOTAX_CLI = path.join(BIN_DIR, 'kotax-cli.exe');

function runCli(args) {
  const out = execFileSync(KOTAX_CLI, args, { encoding: 'utf8' });
  return out.trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForNode(baseArgs, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const info = runCli([...baseArgs, 'getblockcount']);
      if (/^\d+$/.test(info)) return;
    } catch {
      // node still starting
    }
    await sleep(300);
  }
  throw new Error('Timed out waiting for kotaxd');
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function verifyWithRegtestNode() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotax-verify-keys-'));
  const rpcPort = 39568;
  const p2pPort = 39567;
  const rpcUser = 'verifyuser';
  const rpcPass = 'verifypass';
  const baseArgs = [
    `-datadir=${tmpDir}`,
    '-regtest',
    `-rpcport=${rpcPort}`,
    `-rpcuser=${rpcUser}`,
    `-rpcpassword=${rpcPass}`,
  ];

  // Start temporary isolated regtest kotaxd (no external network, no mainnet funds)
  const { spawn } = await import('node:child_process');
  const daemon = spawn(
    KOTAXD,
    [
      `-datadir=${tmpDir}`,
      '-regtest',
      `-port=${p2pPort}`,
      `-rpcport=${rpcPort}`,
      `-rpcuser=${rpcUser}`,
      `-rpcpassword=${rpcPass}`,
      '-listen=0',
      '-disablewallet=1',
      '-printtoconsole=0',
    ],
    { stdio: 'ignore' }
  );

  try {
    await waitForNode(baseArgs);

    const mnemonic = createMnemonic(128);
    const mainnetWallet = deriveFromMnemonic(mnemonic, { networkId: 'mainnet', index: 0 });
    const regtestWallet = deriveFromMnemonic(mnemonic, { networkId: 'regtest', index: 0 });
    const reimportedMainnet = importFromWif(mainnetWallet.wif, 'mainnet');

    assert(mainnetWallet.address.startsWith('K'), `Mainnet address must start with K, got ${mainnetWallet.address}`);
    assert(isValidAddress(mainnetWallet.address, 'mainnet'), 'Mainnet address validation failed');
    assert(reimportedMainnet.address === mainnetWallet.address, 'WIF round-trip mismatch (mainnet)');

    // 1. Validate regtest address with kotaxd
    const regVal = JSON.parse(runCli([...baseArgs, 'validateaddress', regtestWallet.address]));
    assert(regVal.isvalid === true, `kotax-cli validateaddress failed for regtest: ${JSON.stringify(regVal)}`);

    // 2. Verify descriptor pkh(<WIF>) -> deriveaddresses matches our generated regtest address!
    const descInfo = JSON.parse(runCli([...baseArgs, 'getdescriptorinfo', `pkh(${regtestWallet.wif})`]));
    const derived = JSON.parse(runCli([...baseArgs, 'deriveaddresses', descInfo.descriptor]));
    assert(Array.isArray(derived) && derived[0] === regtestWallet.address,
      `Descriptor mismatch: expected ${regtestWallet.address}, got ${JSON.stringify(derived)}`);

    console.log('=== KEY & ADDRESS VERIFICATION PASSED ===');
    console.log('Mnemonic (test only):', mnemonic);
    console.log('Mainnet path        :', mainnetWallet.path);
    console.log('Mainnet address     :', mainnetWallet.address);
    console.log('Mainnet WIF         :', mainnetWallet.wif.slice(0, 6) + '...' + mainnetWallet.wif.slice(-4));
    console.log('Regtest address     :', regtestWallet.address);
    console.log('Regtest validate    :', regVal.isvalid);
    console.log('Descriptor match    :', derived[0] === regtestWallet.address);
  } finally {
    try {
      runCli([...baseArgs, 'stop']);
    } catch {
      daemon.kill();
    }
    await sleep(800);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function verifyMainnetAddressDirect() {
  // Also validate mainnet prefix 45 / WIF 173 directly against a temporary mainnet offline kotaxd
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotax-verify-main-'));
  const rpcPort = 39578;
  const p2pPort = 39577;
  const rpcUser = 'verifyuser';
  const rpcPass = 'verifypass';
  const baseArgs = [
    `-datadir=${tmpDir}`,
    `-rpcport=${rpcPort}`,
    `-rpcuser=${rpcUser}`,
    `-rpcpassword=${rpcPass}`,
  ];

  const { spawn } = await import('node:child_process');
  const daemon = spawn(
    KOTAXD,
    [
      `-datadir=${tmpDir}`,
      `-port=${p2pPort}`,
      `-rpcport=${rpcPort}`,
      `-rpcuser=${rpcUser}`,
      `-rpcpassword=${rpcPass}`,
      '-listen=0',
      '-connect=0',
      '-dnsseed=0',
      '-disablewallet=1',
      '-printtoconsole=0',
    ],
    { stdio: 'ignore' }
  );

  try {
    await waitForNode(baseArgs);

    const mnemonic = createMnemonic(128);
    const mainnetWallet = deriveFromMnemonic(mnemonic, { networkId: 'mainnet', index: 0 });
    const val = JSON.parse(runCli([...baseArgs, 'validateaddress', mainnetWallet.address]));
    assert(val.isvalid === true, `Mainnet validateaddress failed: ${JSON.stringify(val)}`);

    const descInfo = JSON.parse(runCli([...baseArgs, 'getdescriptorinfo', `pkh(${mainnetWallet.wif})`]));
    const derived = JSON.parse(runCli([...baseArgs, 'deriveaddresses', descInfo.descriptor]));
    assert(Array.isArray(derived) && derived[0] === mainnetWallet.address,
      `Mainnet descriptor mismatch: expected ${mainnetWallet.address}, got ${JSON.stringify(derived)}`);

    console.log('=== MAINNET OFFLINE KOTAXD VERIFICATION PASSED ===');
    console.log('Mainnet address     :', mainnetWallet.address);
    console.log('kotax-cli isvalid   :', val.isvalid);
    console.log('descriptor derived  :', derived[0]);
    console.log('EXACT MATCH         :', derived[0] === mainnetWallet.address);
  } finally {
    try {
      runCli([...baseArgs, 'stop']);
    } catch {
      daemon.kill();
    }
    await sleep(800);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await verifyWithRegtestNode();
await verifyMainnetAddressDirect();
