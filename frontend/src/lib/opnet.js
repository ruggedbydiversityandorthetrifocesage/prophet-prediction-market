/**
 * OPNet interaction utilities.
 * Uses window.opnet (OP_WALLET browser extension) for signing.
 * Uses fetch for read-only RPC calls.
 *
 * Pattern from RST project (server/engine/src/web/index.ts).
 */
import { CONFIG } from '../config.js';

// ─── Read-only RPC calls ──────────────────────────────────────────────────────

/**
 * Call a contract method (read-only, no signing).
 * Returns raw hex response from the contract.
 */
export async function callContract(contractAddress, selector, encodedArgs = '') {
  const calldata = selector.replace('0x', '') + encodedArgs;
  const body = {
    jsonrpc: '2.0',
    method: 'btc_call',
    params: [
      {
        to: contractAddress,
        data: '0x' + calldata,
      },
      'latest',
    ],
    id: Date.now(),
  };

  const res = await fetch(CONFIG.RPC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || 'RPC error');

  // Response is base64-encoded (as in RST project)
  const b64 = json.result;
  if (!b64) return '';
  const bytes = atob(b64);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes.charCodeAt(i).toString(16).padStart(2, '0');
  }
  return hex;
}

// ─── Decode helpers ───────────────────────────────────────────────────────────

/**
 * Decode market data from getMarket() response hex.
 * Layout (164 bytes):
 *   [0:32]   creator address
 *   [32:33]  type (u8)
 *   [33:65]  targetValue (u256)
 *   [65:97]  deadline (u256)
 *   [97:99]  oddsMultiplier (u16)
 *   [99:100] status (u8)
 *   [100:132] totalMatchedYes (u256)
 *   [132:164] totalMatchedNo (u256)
 */
export function decodeMarket(id, hex) {
  if (!hex || hex.length < 328) return null; // 164 bytes * 2 hex chars
  let off = 0;
  const creator = '0x' + hex.slice(off, off + 64); off += 64;
  const type = parseInt(hex.slice(off, off + 2), 16); off += 2;
  const targetValue = BigInt('0x' + hex.slice(off, off + 64)); off += 64;
  const deadline = BigInt('0x' + hex.slice(off, off + 64)); off += 64;
  const odds = parseInt(hex.slice(off, off + 4), 16); off += 4;
  const status = parseInt(hex.slice(off, off + 2), 16); off += 2;
  const matchedYes = BigInt('0x' + hex.slice(off, off + 64)); off += 64;
  const matchedNo = BigInt('0x' + hex.slice(off, off + 64));

  return {
    id,
    creator,
    type,
    targetValue,
    deadline,
    odds,
    status,
    matchedYes,
    matchedNo,
  };
}

/**
 * Decode bet data from getBet() response hex.
 * Layout (98 bytes):
 *   [0:32]  bettor address
 *   [32:64] marketId (u256)
 *   [64:65] side bool (1=YES, 0=NO)
 *   [65:97] amount (u256)
 *   [97:98] status (u8)
 */
export function decodeBet(id, hex) {
  if (!hex || hex.length < 196) return null;
  let off = 0;
  const bettor = '0x' + hex.slice(off, off + 64); off += 64;
  const marketId = BigInt('0x' + hex.slice(off, off + 64)); off += 64;
  const side = parseInt(hex.slice(off, off + 2), 16) !== 0; off += 2;
  const amount = BigInt('0x' + hex.slice(off, off + 64)); off += 64;
  const status = parseInt(hex.slice(off, off + 2), 16);

  return { id, bettor, marketId: Number(marketId), side, amount, status };
}

// ─── Encoding helpers ─────────────────────────────────────────────────────────

export function encodeU256(n) {
  return BigInt(n).toString(16).padStart(64, '0');
}

export function encodeU8(n) {
  return (n & 0xff).toString(16).padStart(2, '0');
}

export function encodeU16(n) {
  return (n & 0xffff).toString(16).padStart(4, '0');
}

export function encodeBool(b) {
  return b ? '01' : '00';
}

export function encodeAddress(addrHex) {
  // Address is 32 bytes, passed as hex (with or without 0x)
  return addrHex.replace('0x', '').padStart(64, '0');
}

// ─── Write call (requires wallet signing) ────────────────────────────────────

/**
 * Send a signed transaction to a contract method.
 * Uses window.opnet.web3.signInteraction (OP_WALLET browser API).
 *
 * @param {string} contractAddress - Target contract opt1 address
 * @param {string} contractPubKey - tweakedPubKey of the contract (hex, 32 bytes)
 * @param {string} selector - 4-byte function selector (hex, with 0x)
 * @param {string} encodedArgs - Hex-encoded arguments (no 0x prefix)
 * @param {bigint} [btcValue=0n] - Satoshis to include in the output (for placeBet)
 * @returns {Promise<string>} Transaction ID
 */
export async function sendInteraction(contractAddress, contractPubKey, selector, encodedArgs, btcValue = 0n) {
  if (!window.opnet?.web3?.signInteraction) {
    throw new Error('OP_WALLET not detected or outdated version');
  }

  const calldata = selector.replace('0x', '') + encodedArgs;

  const interactionParams = {
    to: contractAddress,
    contract: contractPubKey, // tweakedPubKey (32 bytes hex)
    data: '0x' + calldata,
    value: btcValue > 0n ? btcValue.toString() : undefined,
  };

  const signedTx = await window.opnet.web3.signInteraction(interactionParams);
  if (!signedTx) throw new Error('User rejected the transaction');

  // Broadcast via OP_WALLET
  const txid = await window.opnet.sendRawTransaction(signedTx);
  return txid;
}
