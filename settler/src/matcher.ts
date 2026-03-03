/**
 * P2P Bet Matching — pairs queued YES and NO bets by amount.
 *
 * Algorithm:
 *   1. Collect all QUEUED bets grouped by marketId
 *   2. For each open market, sort YES and NO bets by amount
 *   3. Match bets with equal amounts (exact match, no partial fills)
 *   4. Call matchBets() on-chain for each pair
 *
 * The contract enforces: amounts must be equal, bets on same market, correct sides.
 */
import { Bet, Market } from './rpc.js';
import { matchBets } from './contract.js';
import { CONFIG } from './config.js';

interface BetPair {
  betIdYes: number;
  betIdNo: number;
  amount: bigint;
  marketId: number;
}

/**
 * Find and execute bet matches for a set of open markets.
 */
export async function runMatcher(
  markets: Market[],
  bets: Bet[]
): Promise<number> {
  const openMarkets = markets.filter(m => m.status === 0);
  const queuedBets = bets.filter(b => b.status === 0);

  if (queuedBets.length === 0) return 0;

  let matched = 0;

  for (const market of openMarkets) {
    const marketBets = queuedBets.filter(b => b.marketId === market.id);
    if (marketBets.length < 2) continue;

    const pairs = findPairs(marketBets);
    for (const pair of pairs) {
      try {
        const txid = await matchBets(pair.betIdYes, pair.betIdNo);
        console.log(
          `[matcher] Matched Market#${pair.marketId} YES#${pair.betIdYes} <-> NO#${pair.betIdNo} ` +
          `amount=${pair.amount} txid=${txid.slice(0, 20)}...`
        );
        matched++;
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error(`[matcher] matchBets failed: ${msg}`);
      }
      // Small delay between transactions
      await sleep(2000);
    }
  }

  return matched;
}

/**
 * Find pairs of equal-amount YES/NO bets.
 * Returns pairs sorted by amount desc (largest bets matched first).
 */
function findPairs(bets: Bet[]): BetPair[] {
  const yes = bets.filter(b => b.side);
  const no = bets.filter(b => !b.side);

  // Group by amount
  const yesMap = new Map<bigint, number[]>();
  for (const b of yes) {
    if (!yesMap.has(b.amount)) yesMap.set(b.amount, []);
    yesMap.get(b.amount)!.push(b.id);
  }

  const pairs: BetPair[] = [];

  for (const b of no) {
    if (b.amount < CONFIG.MIN_BET_SATS) continue;
    const yesList = yesMap.get(b.amount);
    if (yesList && yesList.length > 0) {
      const yesId = yesList.shift()!;
      pairs.push({
        betIdYes: yesId,
        betIdNo: b.id,
        amount: b.amount,
        marketId: b.marketId,
      });
    }
  }

  return pairs.sort((a, b) => (a.amount < b.amount ? 1 : -1));
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}
