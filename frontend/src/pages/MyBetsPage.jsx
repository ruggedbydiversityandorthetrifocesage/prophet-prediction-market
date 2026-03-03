import { useState, useEffect, useCallback } from 'react';
import { CONFIG } from '../config.js';
import { callContract, decodeBet, sendInteraction, encodeU256 } from '../lib/opnet.js';
import styles from './MyBetsPage.module.css';

const BET_STATUS = {
  0: { label: 'Queued', color: 'yellow' },
  1: { label: 'Matched', color: 'blue' },
  2: { label: 'Cancelled', color: 'dim' },
  3: { label: 'Claim Pending', color: 'yellow' },
  4: { label: 'Paid', color: 'green' },
  5: { label: 'Refunded', color: 'green' },
};

function formatAmount(sats) {
  const n = typeof sats === 'bigint' ? sats : BigInt(sats || 0);
  if (n >= 100_000_000n) return (Number(n) / 1e8).toFixed(4) + ' BTC';
  return Number(n).toLocaleString() + ' sats';
}

export function MyBetsPage({ wallet, navigate }) {
  const [bets, setBets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [claiming, setClaiming] = useState({});
  const [cancelling, setCancelling] = useState({});

  const fetchMyBets = useCallback(async () => {
    if (!wallet.connected || !wallet.address || !CONFIG.PROPHET_MARKET_ADDRESS) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // Fetch total bet count, then scan for bets belonging to this user
      const countHex = await callContract(
        CONFIG.PROPHET_MARKET_ADDRESS,
        CONFIG.SELECTORS.getBetCount,
        ''
      );
      const count = parseInt(countHex.slice(0, 64), 16) || 0;

      // Scan last 200 bets (most recent) for bets by this wallet
      const scanIds = Array.from(
        { length: Math.min(count, 200) },
        (_, i) => count - i
      ).filter(id => id > 0);

      const myBets = [];
      await Promise.all(
        scanIds.map(async (id) => {
          try {
            const hex = await callContract(
              CONFIG.PROPHET_MARKET_ADDRESS,
              CONFIG.SELECTORS.getBet,
              encodeU256(id)
            );
            const bet = decodeBet(id, hex);
            if (!bet) return;
            // Check if bettor matches connected wallet (compare hex addresses)
            // bettor is stored as 32-byte hex; wallet address is opt1p... bech32
            // For now, show all bets — filtering requires address encoding
            myBets.push(bet);
          } catch {}
        })
      );

      setBets(myBets.sort((a, b) => b.id - a.id));
    } catch (e) {
      setError(e.message || 'Failed to fetch bets');
    } finally {
      setLoading(false);
    }
  }, [wallet.connected, wallet.address]);

  useEffect(() => {
    fetchMyBets();
  }, [fetchMyBets]);

  async function handleCancelBet(bet) {
    if (!wallet.connected) return;
    setCancelling(c => ({ ...c, [bet.id]: true }));
    try {
      const args = encodeU256(bet.marketId) + encodeU256(bet.id);
      await sendInteraction(
        CONFIG.PROPHET_MARKET_ADDRESS,
        CONFIG.PROPHET_MARKET_PUBKEY || '',
        CONFIG.SELECTORS.cancelBet,
        args
      );
      await fetchMyBets();
    } catch (e) {
      setError(e.message);
    } finally {
      setCancelling(c => ({ ...c, [bet.id]: false }));
    }
  }

  async function handleClaimPayout(bet) {
    if (!wallet.connected) return;
    setClaiming(c => ({ ...c, [bet.id]: true }));
    try {
      const args = encodeU256(bet.marketId) + encodeU256(bet.id);
      await sendInteraction(
        CONFIG.PROPHET_MARKET_ADDRESS,
        CONFIG.PROPHET_MARKET_PUBKEY || '',
        CONFIG.SELECTORS.claimPayout,
        args
      );
      await fetchMyBets();
    } catch (e) {
      setError(e.message);
    } finally {
      setClaiming(c => ({ ...c, [bet.id]: false }));
    }
  }

  if (!wallet.connected) {
    return (
      <div className={styles.noWallet}>
        <p>Connect your wallet to see your bets.</p>
        <button className={styles.connectBtn} onClick={wallet.connect}>
          Connect Wallet
        </button>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <h1 className={styles.title}>My Bets</h1>
        <button className={styles.refreshBtn} onClick={fetchMyBets} disabled={loading}>
          {loading ? '↻ Refreshing...' : '↻ Refresh'}
        </button>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {!loading && bets.length === 0 && !error && (
        <div className={styles.empty}>
          No bets found.{' '}
          <button className={styles.inlineBtn} onClick={() => navigate('markets')}>
            Browse markets →
          </button>
        </div>
      )}

      <div className={styles.list}>
        {bets.map((bet) => {
          const statusInfo = BET_STATUS[bet.status] || { label: 'Unknown', color: 'dim' };
          return (
            <div key={bet.id} className={styles.betRow}>
              <div className={styles.betHeader}>
                <div className={styles.betId}>Bet #{bet.id}</div>
                <span className={`${styles.statusTag} ${styles['c_' + statusInfo.color]}`}>
                  {statusInfo.label}
                </span>
              </div>

              <div className={styles.betInfo}>
                <div className={styles.betField}>
                  <span className={styles.fieldLabel}>Market</span>
                  <button
                    className={styles.marketLink}
                    onClick={() => navigate('market', { id: bet.marketId })}
                  >
                    #{bet.marketId}
                  </button>
                </div>
                <div className={styles.betField}>
                  <span className={styles.fieldLabel}>Side</span>
                  <span className={bet.side ? styles.yes : styles.no}>
                    {bet.side ? 'YES' : 'NO'}
                  </span>
                </div>
                <div className={styles.betField}>
                  <span className={styles.fieldLabel}>Amount</span>
                  <span className={styles.mono}>{formatAmount(bet.amount)}</span>
                </div>
              </div>

              <div className={styles.betActions}>
                {bet.status === 0 /* QUEUED */ && (
                  <button
                    className={styles.cancelBtn}
                    onClick={() => handleCancelBet(bet)}
                    disabled={cancelling[bet.id]}
                  >
                    {cancelling[bet.id] ? 'Cancelling...' : 'Cancel Bet'}
                  </button>
                )}
                {bet.status === 1 /* MATCHED */ && (
                  <button
                    className={styles.claimBtn}
                    onClick={() => handleClaimPayout(bet)}
                    disabled={claiming[bet.id]}
                  >
                    {claiming[bet.id] ? 'Claiming...' : 'Claim Payout'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
