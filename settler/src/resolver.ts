/**
 * Market Resolver — handles Tier 2 market resolution and payout triggering.
 *
 * Tier 1 (BLOCK_HEIGHT, MOTOSWAP_TVL): Anyone calls resolve() directly on-chain.
 * Tier 2 (BLOCK_TIME=2, TX_COUNT=3): Settler reads OPNet RPC and calls resolve() with outcome.
 *
 * Payout flow:
 *   1. User calls claimPayout() on-chain → status = CLAIM_PENDING
 *   2. Settler detects CLAIM_PENDING → sends BTC from pot wallet → calls markClaimPaid()
 *
 * Refund flow:
 *   1. User calls cancelBet() → status = CANCELLED
 *   2. Settler detects CANCELLED → sends BTC refund → calls acknowledgeRefund()
 */
import { Market, Bet, callContract, getBlockNumber, encodeU256 } from './rpc.js';
import { resolveMarket, acknowledgeRefund, markClaimPaid } from './contract.js';
import { sendBTCFromPotWallet } from './btcPayout.js';
import { CONFIG } from './config.js';

/**
 * Check Tier 2 open markets for resolution criteria.
 * BLOCK_TIME and TX_COUNT markets require reading chain data and settler signature.
 */
export async function resolveTier2Markets(markets: Market[]): Promise<void> {
  const tier2Open = markets.filter(m => m.status === 0 && (m.type === 2 || m.type === 3));

  const currentBlock = await getBlockNumber();

  for (const market of tier2Open) {
    try {
      // Only attempt resolution after deadline
      if (currentBlock < market.deadline) continue;

      let outcome: boolean;

      if (market.type === 2) {
        // BLOCK_TIME: get latest block time from RPC
        outcome = await resolveBlockTimeMarket(market);
      } else {
        // TX_COUNT: get latest block tx count from RPC
        outcome = await resolveTxCountMarket(market);
      }

      const txid = await resolveMarket(market.id, outcome);
      console.log(
        `[resolver] Resolved Market#${market.id} type=${market.type} outcome=${outcome ? 'YES' : 'NO'} tx=${txid.slice(0, 20)}...`
      );
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`[resolver] Failed to resolve market #${market.id}: ${msg}`);
    }
  }
}

/**
 * Process CLAIM_PENDING bets — send BTC payout from pot wallet, then mark paid.
 */
export async function processPayouts(bets: Bet[], markets: Market[]): Promise<void> {
  const claimPending = bets.filter(b => b.status === 3);

  for (const bet of claimPending) {
    const market = markets.find(m => m.id === bet.marketId);
    if (!market) continue;

    try {
      // Calculate payout: bet amount * odds / 100
      const payout = (bet.amount * BigInt(market.odds)) / 100n;

      // Get bettor BTC address from hex (this is the OPNet address hash)
      // In a real system, we'd need to look up the bettor's BTC address
      // For now, we decode from the stored address hex
      const bettorAddr = await resolveBettorBTCAddress(bet.bettor);
      if (!bettorAddr) {
        console.warn(`[resolver] Cannot resolve BTC address for bet#${bet.id}`);
        continue;
      }

      // Send BTC from pot wallet
      const payoutTxid = await sendBTCFromPotWallet(bettorAddr, payout);
      console.log(
        `[resolver] Payout sent for Bet#${bet.id}: ${payout} sats to ${bettorAddr.slice(0, 12)}... tx=${payoutTxid.slice(0, 20)}...`
      );

      // Mark paid on-chain
      const markTxid = await markClaimPaid(bet.id);
      console.log(`[resolver] markClaimPaid Bet#${bet.id} tx=${markTxid.slice(0, 20)}...`);

      await sleep(2000);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`[resolver] Payout failed for bet#${bet.id}: ${msg}`);
    }
  }
}

/**
 * Process CANCELLED bets — send BTC refund from pot wallet, then acknowledge.
 */
export async function processRefunds(bets: Bet[]): Promise<void> {
  const cancelled = bets.filter(b => b.status === 2);

  for (const bet of cancelled) {
    try {
      const bettorAddr = await resolveBettorBTCAddress(bet.bettor);
      if (!bettorAddr) continue;

      // Refund full bet amount
      const refundTxid = await sendBTCFromPotWallet(bettorAddr, bet.amount);
      console.log(
        `[resolver] Refund sent for Bet#${bet.id}: ${bet.amount} sats tx=${refundTxid.slice(0, 20)}...`
      );

      // Acknowledge on-chain
      const ackTxid = await acknowledgeRefund(bet.id);
      console.log(`[resolver] acknowledgeRefund Bet#${bet.id} tx=${ackTxid.slice(0, 20)}...`);

      await sleep(2000);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`[resolver] Refund failed for bet#${bet.id}: ${msg}`);
    }
  }
}

// ─── Tier 2 Oracle Logic ──────────────────────────────────────────────────────

/**
 * Determine BLOCK_TIME market outcome.
 * Returns true (YES) if latest block time <= targetValue seconds.
 * OPNet block time can be read from block metadata.
 */
async function resolveBlockTimeMarket(market: Market): Promise<boolean> {
  // Fetch latest block and check timestamp
  const res = await fetch(CONFIG.RPC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      method: 'eth_getBlockByNumber',
      params: ['latest', false],
      id: Date.now(),
    }),
  });
  const json = await res.json() as { result?: { timestamp?: string; parentTimestamp?: string } };
  if (!json.result?.timestamp || !json.result?.parentTimestamp) {
    throw new Error('Cannot fetch block timestamps');
  }
  const blockTime = BigInt(json.result.timestamp) - BigInt(json.result.parentTimestamp);
  console.log(`[resolver] BLOCK_TIME=${blockTime}s, target=${market.targetValue}s`);
  return blockTime <= market.targetValue;
}

/**
 * Determine TX_COUNT market outcome.
 * Returns true (YES) if block transaction count >= targetValue.
 */
async function resolveTxCountMarket(market: Market): Promise<boolean> {
  const res = await fetch(CONFIG.RPC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      method: 'eth_getBlockByNumber',
      params: ['latest', true],
      id: Date.now(),
    }),
  });
  const json = await res.json() as { result?: { transactions?: unknown[] } };
  const txCount = BigInt(json.result?.transactions?.length || 0);
  console.log(`[resolver] TX_COUNT=${txCount}, target=${market.targetValue}`);
  return txCount >= market.targetValue;
}

/**
 * Attempt to resolve the bettor's Bitcoin address from their OPNet address hash.
 * The OPNet address is the SHA256 hash of their MLDSA public key.
 * Their BTC address must be looked up from the transaction history or a wallet API.
 *
 * For MVP: we query getPublicKeyInfo on the OPNet RPC to get their BTC address.
 */
async function resolveBettorBTCAddress(bettorHex: string): Promise<string | null> {
  try {
    const res = await fetch(CONFIG.RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'opnet_getPublicKeyInfo',
        params: ['0x' + bettorHex],
        id: Date.now(),
      }),
    });
    const json = await res.json() as { result?: { p2wpkh?: string; p2tr?: string } };
    return json.result?.p2wpkh || json.result?.p2tr || null;
  } catch {
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}
