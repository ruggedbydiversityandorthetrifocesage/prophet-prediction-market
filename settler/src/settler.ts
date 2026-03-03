/**
 * PROPHET Settler — Main loop.
 *
 * The settler is a background service that:
 *   1. Polls OPNet for new bets
 *   2. Matches YES/NO bets by amount (P2P pairing)
 *   3. Resolves Tier 2 markets (BLOCK_TIME, TX_COUNT) using on-chain data
 *   4. Pays out winning bets from the pot wallet
 *   5. Refunds cancelled bets from the pot wallet
 *
 * Run: bun run src/settler.ts
 * Requires .env with SETTLER_WIF, POT_WALLET_WIF, and contract addresses.
 */
import { CONFIG } from './config.js';
import {
  callContract,
  decodeMarket,
  decodeBet,
  getBlockNumber,
  Market,
  Bet,
} from './rpc.js';
import { runMatcher } from './matcher.js';
import { resolveTier2Markets, processPayouts, processRefunds } from './resolver.js';

// ─── Validation ───────────────────────────────────────────────────────────────

function validateConfig() {
  const missing: string[] = [];
  if (!CONFIG.SETTLER_WIF) missing.push('SETTLER_WIF');
  if (!CONFIG.POT_WALLET_WIF) missing.push('POT_WALLET_WIF');
  if (!CONFIG.PROPHET_MARKET_ADDRESS) missing.push('PROPHET_MARKET_ADDRESS');
  if (missing.length > 0) {
    console.error(`[settler] Missing required config: ${missing.join(', ')}`);
    console.error('[settler] Copy .env.example to .env and fill in values');
    process.exit(1);
  }
}

// ─── Data fetching ────────────────────────────────────────────────────────────

async function fetchAllMarkets(): Promise<Market[]> {
  const countHex = await callContract(
    CONFIG.PROPHET_MARKET_ADDRESS,
    CONFIG.SELECTORS.getMarketCount,
    ''
  );
  const count = parseInt(countHex.slice(0, 64), 16) || 0;
  if (count === 0) return [];

  const ids = Array.from({ length: count }, (_, i) => i + 1);
  const results = await Promise.all(
    ids.map(async (id) => {
      try {
        const hex = await callContract(
          CONFIG.PROPHET_MARKET_ADDRESS,
          CONFIG.SELECTORS.getMarket,
          id.toString(16).padStart(64, '0')
        );
        return decodeMarket(id, hex);
      } catch {
        return null;
      }
    })
  );
  return results.filter((m): m is Market => m !== null);
}

async function fetchAllBets(limit: number): Promise<Bet[]> {
  const countHex = await callContract(
    CONFIG.PROPHET_MARKET_ADDRESS,
    CONFIG.SELECTORS.getBetCount,
    ''
  );
  const count = parseInt(countHex.slice(0, 64), 16) || 0;
  if (count === 0) return [];

  const scanIds = Array.from(
    { length: Math.min(count, limit) },
    (_, i) => count - i
  ).filter(id => id > 0);

  const results = await Promise.all(
    scanIds.map(async (id) => {
      try {
        const hex = await callContract(
          CONFIG.PROPHET_MARKET_ADDRESS,
          CONFIG.SELECTORS.getBet,
          id.toString(16).padStart(64, '0')
        );
        return decodeBet(id, hex);
      } catch {
        return null;
      }
    })
  );
  return results.filter((b): b is Bet => b !== null);
}

// ─── Main loop ────────────────────────────────────────────────────────────────

async function runCycle() {
  console.log('\n[settler] ─── Cycle start ───────────────────────────────────');
  const block = await getBlockNumber();
  console.log(`[settler] Current block: #${block}`);

  const [markets, bets] = await Promise.all([
    fetchAllMarkets(),
    fetchAllBets(CONFIG.SCAN_LIMIT),
  ]);
  console.log(`[settler] Fetched ${markets.length} markets, ${bets.length} bets`);

  // 1. Match queued bets
  const matched = await runMatcher(markets, bets);
  if (matched > 0) console.log(`[settler] Matched ${matched} bet pairs`);

  // 2. Resolve Tier 2 markets
  await resolveTier2Markets(markets);

  // 3. Process payouts for CLAIM_PENDING bets
  await processPayouts(bets, markets);

  // 4. Process refunds for CANCELLED bets
  await processRefunds(bets);

  console.log('[settler] ─── Cycle end ───────────────────────────────────');
}

// ─── Entry point ──────────────────────────────────────────────────────────────

async function main() {
  console.log('=================================================');
  console.log('  PROPHET Settler v1.0.0');
  console.log(`  Network: ${CONFIG.NETWORK}`);
  console.log(`  Market: ${CONFIG.PROPHET_MARKET_ADDRESS || '(not set)'}`);
  console.log(`  Poll interval: ${CONFIG.POLL_INTERVAL_MS}ms`);
  console.log('=================================================\n');

  validateConfig();

  // Run immediately, then on interval
  await runCycle().catch(e => console.error('[settler] Cycle error:', e.message));

  setInterval(async () => {
    await runCycle().catch(e => console.error('[settler] Cycle error:', e.message));
  }, CONFIG.POLL_INTERVAL_MS);
}

main();
