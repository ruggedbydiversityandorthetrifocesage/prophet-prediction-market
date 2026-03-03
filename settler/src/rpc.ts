/**
 * OPNet RPC utilities for the settler.
 * Read-only calls + signed transaction broadcast.
 */
import { CONFIG } from './config.js';

let _reqId = 1;

/**
 * Raw JSON-RPC call to the OPNet node.
 */
export async function rpcCall(method: string, params: unknown[]): Promise<unknown> {
  const res = await fetch(CONFIG.RPC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      method,
      params,
      id: _reqId++,
    }),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const json = await res.json() as { result?: unknown; error?: { message?: string } };
  if (json.error) throw new Error(json.error.message || 'RPC error');
  return json.result;
}

/**
 * Call a contract (read-only). Returns raw hex response.
 */
export async function callContract(
  contractAddress: string,
  selector: string,
  encodedArgs: string = ''
): Promise<string> {
  const calldata = selector.replace('0x', '') + encodedArgs;
  const result = await rpcCall('btc_call', [
    { to: contractAddress, data: '0x' + calldata },
    'latest',
  ]) as string | null;

  if (!result) return '';

  // Decode base64 → hex
  const bytes = Buffer.from(result, 'base64');
  return bytes.toString('hex');
}

/**
 * Get current OPNet block number.
 */
export async function getBlockNumber(): Promise<bigint> {
  const result = await rpcCall('eth_blockNumber', []) as string;
  return BigInt(result);
}

// ─── Encoding helpers ─────────────────────────────────────────────────────────

export function encodeU256(n: bigint | number): string {
  return BigInt(n).toString(16).padStart(64, '0');
}

export function encodeU8(n: number): string {
  return (n & 0xff).toString(16).padStart(2, '0');
}

export function encodeBool(b: boolean): string {
  return b ? '01' : '00';
}

// ─── Decode helpers ───────────────────────────────────────────────────────────

/**
 * Decode market from getMarket() hex response (164 bytes).
 */
export function decodeMarket(id: number, hex: string): Market | null {
  if (!hex || hex.length < 328) return null;
  let off = 0;
  const creator = hex.slice(off, off + 64); off += 64;
  const type = parseInt(hex.slice(off, off + 2), 16); off += 2;
  const targetValue = BigInt('0x' + hex.slice(off, off + 64)); off += 64;
  const deadline = BigInt('0x' + hex.slice(off, off + 64)); off += 64;
  const odds = parseInt(hex.slice(off, off + 4), 16); off += 4;
  const status = parseInt(hex.slice(off, off + 2), 16); off += 2;
  const matchedYes = BigInt('0x' + hex.slice(off, off + 64)); off += 64;
  const matchedNo = BigInt('0x' + hex.slice(off, off + 64));
  return { id, creator, type, targetValue, deadline, odds, status, matchedYes, matchedNo };
}

/**
 * Decode bet from getBet() hex response (98 bytes).
 */
export function decodeBet(id: number, hex: string): Bet | null {
  if (!hex || hex.length < 196) return null;
  let off = 0;
  const bettor = hex.slice(off, off + 64); off += 64;
  const marketId = Number(BigInt('0x' + hex.slice(off, off + 64))); off += 64;
  const side = parseInt(hex.slice(off, off + 2), 16) !== 0; off += 2;
  const amount = BigInt('0x' + hex.slice(off, off + 64)); off += 64;
  const status = parseInt(hex.slice(off, off + 2), 16);
  return { id, bettor, marketId, side, amount, status };
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Market {
  id: number;
  creator: string;
  type: number;      // 0=BLOCK_HEIGHT, 1=MOTOSWAP_TVL, 2=BLOCK_TIME, 3=TX_COUNT
  targetValue: bigint;
  deadline: bigint;
  odds: number;
  status: number;    // 0=OPEN, 1=YES, 2=NO, 3=EXPIRED
  matchedYes: bigint;
  matchedNo: bigint;
}

export interface Bet {
  id: number;
  bettor: string;    // hex address (32 bytes)
  marketId: number;
  side: boolean;     // true=YES, false=NO
  amount: bigint;    // satoshis
  status: number;    // 0=QUEUED, 1=MATCHED, 2=CANCELLED, 3=CLAIM_PENDING, 4=PAID, 5=REFUNDED
}
