import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMnemonic, deriveFromMnemonic } from '../src/core/keys.js';
import { buildAndSignP2pkhTx, ktxcToSat, satToKtxc } from '../src/core/tx.js';

const BIN_DIR = 'D:\\01_Projects\\KotaX-Core\\bin\\kotax-win64';
const KOTAXD = path.join(BIN_DIR, 'kotaxd.exe');
const KOTAX_CLI = path.join(BIN_DIR, 'kotax-cli.exe');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function runTest() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotax-verify-tx-'));
  const rpcPort = 39668;
  const p2pPort = 39667;
  const rpcUser = 'txtestuser';
  const rpcPass = 'txtestpass';
  const baseArgs = [
    `-datadir=${tmpDir}`,
    '-regtest',
    `-rpcport=${rpcPort}`,
    `-rpcuser=${rpcUser}`,
    `-rpcpassword=${rpcPass}`,
  ];

  const runCli = (args) => execFileSync(KOTAX_CLI, [...baseArgs, ...args], { encoding: 'utf8' }).trim();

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
      '-txindex=1',
      '-addressindex=1',
      '-spentindex=1',
      '-printtoconsole=0',
    ],
    { stdio: 'ignore' }
  );

  try {
    // Wait for kotaxd ready
    const start = Date.now();
    while (Date.now() - start < 20000) {
      try {
        if (/^\d+$/.test(runCli(['getblockcount']))) break;
      } catch {
        // still starting
      }
      await sleep(300);
    }

    const alice = deriveFromMnemonic(createMnemonic(128), { networkId: 'regtest', index: 0 });
    const bob = deriveFromMnemonic(createMnemonic(128), { networkId: 'regtest', index: 0 });

    // 1. Mine 102 blocks to Alice (block 1 coinbase matures after 101 confirms)
    runCli(['generatetoaddress', '102', alice.address]);

    // 2. Fetch UTXOs via getaddressutxos (exact same RPC our API will expose)
    const utxos = JSON.parse(runCli(['getaddressutxos', JSON.stringify({ addresses: [alice.address] })]));
    assert(utxos.length > 0, 'Alice should have UTXOs after mining');
    // Note: in regtest, only coinbases with depth >= 100 are spendable.
    const currentHeight = Number(runCli(['getblockcount']));
    const matureUtxos = utxos.filter((u) => currentHeight - u.height + 1 >= 101);
    assert(matureUtxos.length > 0, `Expected mature UTXOs at height ${currentHeight}`);

    const spendable = matureUtxos[0];
    console.log('Spendable UTXO:', spendable.txid, 'vout:', spendable.outputIndex, 'sat:', spendable.satoshis);

    // 3. Build & sign transaction using our pure-JS browser wallet module
    const sendAmountSat = ktxcToSat('12.3456789'); // 7 decimals
    const built = buildAndSignP2pkhTx({
      utxos: [spendable],
      toAddress: bob.address,
      amountSat: sendAmountSat,
      changeAddress: alice.address,
      privateKey: alice.privateKey,
      publicKey: alice.publicKey,
      networkId: 'regtest',
    });

    console.log('Built txid     :', built.txid);
    console.log('Size (bytes)   :', built.sizeBytes);
    console.log('Fee (KTXC)     :', satToKtxc(built.feeSat));
    console.log('Change (KTXC)  :', satToKtxc(built.changeSat));

    // 4. Broadcast with sendrawtransaction (same RPC our API will expose)
    const broadcastTxid = runCli(['sendrawtransaction', built.hex]);
    assert(broadcastTxid === built.txid, `TXID mismatch: built ${built.txid}, broadcast ${broadcastTxid}`);

    // 5. Confirm in 1 block and verify Bob received exact amount
    runCli(['generatetoaddress', '1', bob.address]);
    const bobBal = JSON.parse(runCli(['getaddressbalance', JSON.stringify({ addresses: [bob.address] })]));
    const bobUtxos = JSON.parse(runCli(['getaddressutxos', JSON.stringify({ addresses: [bob.address] })]));
    const paymentUtxo = bobUtxos.find((u) => u.txid === broadcastTxid);
    assert(paymentUtxo && BigInt(paymentUtxo.satoshis) === sendAmountSat, 'Bob did not receive exact payment amount');

    // Verify change landed back at Alice
    const aliceUtxosAfter = JSON.parse(runCli(['getaddressutxos', JSON.stringify({ addresses: [alice.address] })]));
    const changeUtxo = aliceUtxosAfter.find((u) => u.txid === broadcastTxid);
    assert(changeUtxo && BigInt(changeUtxo.satoshis) === built.changeSat, 'Alice change UTXO mismatch');

    console.log('=== REGTEST TX SIGN & BROADCAST VERIFICATION PASSED ===');
    console.log('Broadcast TXID :', broadcastTxid);
    console.log('Bob received   :', satToKtxc(paymentUtxo.satoshis), 'tKTXC');
    console.log('Alice change   :', satToKtxc(changeUtxo.satoshis), 'tKTXC');
    console.log('Bob total bal  :', satToKtxc(bobBal.balance), 'tKTXC');
  } finally {
    try {
      runCli(['stop']);
    } catch {
      daemon.kill();
    }
    await sleep(800);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await runTest();
