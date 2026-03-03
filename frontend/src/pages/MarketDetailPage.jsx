import { useState, useEffect, useCallback } from 'react';
import { CONFIG } from '../config.js';
import { callContract, decodeMarket, sendInteraction, encodeU256, encodeU8, encodeBool } from '../lib/opnet.js';
import styles from './MarketDetailPage.module.css';

const STATUS_LABEL = CONFIG.MARKET_STATUS;
const TYPE_LABEL = CONFIG.MARKET_TYPES;

function formatAmount(sats) {
  if (sats === undefined || sats === null) return '—';
  const n = typeof sats === 'bigint' ? sats : BigInt(sats);
  if (n >= 100_000_000n) return (Number(n) / 1e8).toFixed(4) + ' BTC';
  return Number(n).toLocaleString() + ' sats';
}

export function MarketDetailPage({ wallet, marketId, navigate }) {
  const [market, setMarket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Bet panel state
  const [side, setSide] = useState(true); // true=YES, false=NO
  const [betAmountSats, setBetAmountSats] = useState('');
  const [betting, setBetting] = useState(false);
  const [betTxid, setBetTxid] = useState(null);
  const [betError, setBetError] = useState(null);

  // Claim state
  const [claiming, setClaiming] = useState(false);
  const [claimTxid, setClaimTxid] = useState(null);
  const [claimError, setClaimError] = useState(null);

  // Resolve state
  const [resolving, setResolving] = useState(false);
  const [resolveOutcome, setResolveOutcome] = useState(true);
  const [resolveTxid, setResolveTxid] = useState(null);

  // Expire state
  const [expiring, setExpiring] = useState(false);

  const fetchMarket = useCallback(async () => {
    if (!CONFIG.PROPHET_MARKET_ADDRESS) return;
    try {
      const hex = await callContract(
        CONFIG.PROPHET_MARKET_ADDRESS,
        CONFIG.SELECTORS.getMarket,
        encodeU256(marketId)
      );
      const m = decodeMarket(marketId, hex);
      setMarket(m);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [marketId]);

  useEffect(() => {
    fetchMarket();
    const t = setInterval(fetchMarket, 15_000);
    return () => clearInterval(t);
  }, [fetchMarket]);

  async function handlePlaceBet() {
    if (!wallet.connected) return;
    setBetting(true);
    setBetError(null);
    setBetTxid(null);
    try {
      const sats = BigInt(Math.round(parseFloat(betAmountSats) * 1e8));
      if (sats <= 0n) throw new Error('Enter a valid bet amount');

      const args =
        encodeU256(marketId) +
        encodeBool(side) +
        encodeU256(sats);

      const txid = await sendInteraction(
        CONFIG.PROPHET_MARKET_ADDRESS,
        CONFIG.PROPHET_MARKET_PUBKEY || '',
        CONFIG.SELECTORS.placeBet,
        args,
        sats // BTC output to pot wallet
      );
      setBetTxid(txid);
    } catch (e) {
      setBetError(e.message || 'Transaction failed');
    } finally {
      setBetting(false);
    }
  }

  async function handleResolve() {
    if (!wallet.connected) return;
    setResolving(true);
    try {
      const args = encodeU256(marketId) + encodeBool(resolveOutcome);
      const txid = await sendInteraction(
        CONFIG.PROPHET_MARKET_ADDRESS,
        CONFIG.PROPHET_MARKET_PUBKEY || '',
        CONFIG.SELECTORS.resolve,
        args
      );
      setResolveTxid(txid);
      setTimeout(fetchMarket, 5000);
    } catch (e) {
      setError(e.message);
    } finally {
      setResolving(false);
    }
  }

  async function handleExpire() {
    if (!wallet.connected) return;
    setExpiring(true);
    try {
      const args = encodeU256(marketId);
      await sendInteraction(
        CONFIG.PROPHET_MARKET_ADDRESS,
        CONFIG.PROPHET_MARKET_PUBKEY || '',
        CONFIG.SELECTORS.expireMarket,
        args
      );
      setTimeout(fetchMarket, 5000);
    } catch (e) {
      setError(e.message);
    } finally {
      setExpiring(false);
    }
  }

  if (loading) return <div className={styles.loading}>Loading market...</div>;
  if (error) return <div className={styles.error}>{error}</div>;
  if (!market) return <div className={styles.error}>Market not found</div>;

  const isOpen = market.status === 0;
  const isResolved = market.status === 1 || market.status === 2;
  const isExpired = market.status === 3;
  const typeLabel = TYPE_LABEL[market.type] || 'Unknown';
  const totalLiquidity = market.matchedYes + market.matchedNo;

  // Calculate implied odds display
  const yesOdds = `${(market.odds / 100).toFixed(2)}x`;
  const noOdds = `${(market.odds / 100).toFixed(2)}x`; // symmetric p2p

  return (
    <div className={styles.page}>
      <button className={styles.back} onClick={() => navigate('markets')}>
        ← Back to Markets
      </button>

      <div className={styles.layout}>
        {/* Left: Market Info */}
        <div className={styles.info}>
          <div className={styles.headerRow}>
            <span className={styles.typeTag}>{typeLabel}</span>
            <span className={`${styles.statusBadge} ${styles['s' + market.status]}`}>
              {STATUS_LABEL[market.status]}
            </span>
          </div>

          <div className={styles.marketId}>Market #{marketId}</div>

          <div className={styles.targetBox}>
            <div className={styles.targetLabel}>Target Value</div>
            <div className={styles.targetValue}>{market.targetValue.toLocaleString()}</div>
          </div>

          <div className={styles.statsGrid}>
            <div className={styles.statBox}>
              <div className={styles.statLabel}>Deadline Block</div>
              <div className={styles.statVal}>#{market.deadline.toLocaleString()}</div>
            </div>
            <div className={styles.statBox}>
              <div className={styles.statLabel}>Odds Multiplier</div>
              <div className={styles.statVal}>{yesOdds}</div>
            </div>
            <div className={styles.statBox}>
              <div className={styles.statLabel}>YES Pool</div>
              <div className={`${styles.statVal} ${styles.yes}`}>{formatAmount(market.matchedYes)}</div>
            </div>
            <div className={styles.statBox}>
              <div className={styles.statLabel}>NO Pool</div>
              <div className={`${styles.statVal} ${styles.no}`}>{formatAmount(market.matchedNo)}</div>
            </div>
          </div>

          {totalLiquidity > 0n && (
            <div className={styles.poolBar}>
              <div
                className={styles.yesBar}
                style={{ width: `${Number((market.matchedYes * 100n) / totalLiquidity)}%` }}
              />
            </div>
          )}

          {/* Tier 2 resolution notice */}
          {(market.type === 2 || market.type === 3) && (
            <div className={styles.notice}>
              ⚡ This market resolves via the trusted PROPHET settler service.
              Resolution happens automatically when the settler detects the outcome.
            </div>
          )}

          {/* Tier 1 resolution: anyone can trigger */}
          {isOpen && (market.type === 0 || market.type === 1) && wallet.connected && (
            <div className={styles.resolveBox}>
              <div className={styles.resolveTitle}>Trigger Resolution</div>
              <p className={styles.resolveNote}>
                Anyone can resolve this market — the outcome is determined by on-chain state.
              </p>
              <button
                className={styles.resolveBtn}
                onClick={handleResolve}
                disabled={resolving}
              >
                {resolving ? 'Resolving...' : 'Resolve Market'}
              </button>
              {resolveTxid && (
                <div className={styles.txid}>Tx: {resolveTxid.slice(0, 20)}...</div>
              )}
            </div>
          )}

          {/* Expire */}
          {isOpen && wallet.connected && (
            <button
              className={styles.expireBtn}
              onClick={handleExpire}
              disabled={expiring}
            >
              {expiring ? 'Expiring...' : 'Expire Market (past deadline)'}
            </button>
          )}
        </div>

        {/* Right: Bet Panel */}
        <div className={styles.betPanel}>
          <h2 className={styles.panelTitle}>Place Bet</h2>

          {!wallet.connected && (
            <div className={styles.connectPrompt}>
              <p>Connect your wallet to place bets</p>
              <button className={styles.connectBtn} onClick={wallet.connect}>
                Connect Wallet
              </button>
            </div>
          )}

          {wallet.connected && !isOpen && (
            <div className={styles.closedNotice}>
              {isResolved ? 'Market has been resolved.' : 'Market is closed to new bets.'}
            </div>
          )}

          {wallet.connected && isOpen && (
            <>
              <div className={styles.sideToggle}>
                <button
                  className={`${styles.sideBtn} ${side ? styles.yesActive : ''}`}
                  onClick={() => setSide(true)}
                >
                  YES
                </button>
                <button
                  className={`${styles.sideBtn} ${!side ? styles.noActive : ''}`}
                  onClick={() => setSide(false)}
                >
                  NO
                </button>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel}>Bet Amount (BTC)</label>
                <div className={styles.inputRow}>
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    className={styles.input}
                    value={betAmountSats}
                    onChange={(e) => setBetAmountSats(e.target.value)}
                    placeholder="0.001"
                  />
                  <span className={styles.unit}>BTC</span>
                </div>
              </div>

              {betAmountSats && !isNaN(parseFloat(betAmountSats)) && (
                <div className={styles.potentialPayout}>
                  <span>Potential payout: </span>
                  <strong>
                    {(parseFloat(betAmountSats) * market.odds / 100).toFixed(4)} BTC
                  </strong>
                </div>
              )}

              <div className={styles.betNote}>
                Your BTC will be sent to the PROPHET pot wallet.
                Payouts are distributed automatically after market resolution.
              </div>

              <button
                className={`${styles.betBtn} ${side ? styles.betBtnYes : styles.betBtnNo}`}
                onClick={handlePlaceBet}
                disabled={betting || !betAmountSats}
              >
                {betting ? 'Placing Bet...' : `Bet ${side ? 'YES' : 'NO'}`}
              </button>

              {betTxid && (
                <div className={styles.successMsg}>
                  ✓ Bet placed! Tx: {betTxid.slice(0, 20)}...
                  <br />
                  <span className={styles.pendingNote}>
                    Your bet will appear once the settler matches it.
                  </span>
                </div>
              )}

              {betError && (
                <div className={styles.errorMsg}>{betError}</div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
