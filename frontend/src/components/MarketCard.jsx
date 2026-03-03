import { CONFIG } from '../config.js';
import styles from './MarketCard.module.css';

const STATUS_CLASSES = {
  0: 'open',
  1: 'yes',
  2: 'no',
  3: 'expired',
};

const TYPE_ICONS = {
  0: '📦',
  1: '💧',
  2: '⏱',
  3: '🔢',
};

function formatAmount(sats) {
  if (sats === 0n) return '0 sats';
  if (sats >= 100_000_000n) return (Number(sats) / 1e8).toFixed(4) + ' BTC';
  return Number(sats).toLocaleString() + ' sats';
}

export function MarketCard({ market, onClick }) {
  const statusLabel = CONFIG.MARKET_STATUS[market.status] || 'Unknown';
  const typeLabel = CONFIG.MARKET_TYPES[market.type] || 'Unknown';
  const statusClass = STATUS_CLASSES[market.status] || 'open';
  const totalLiquidity = market.matchedYes + market.matchedNo;
  const oddsDisplay = (market.odds / 100).toFixed(2) + 'x';

  return (
    <div className={styles.card} onClick={onClick}>
      <div className={styles.header}>
        <div className={styles.typeTag}>
          {TYPE_ICONS[market.type]} {typeLabel}
        </div>
        <span className={`${styles.status} ${styles[statusClass]}`}>
          {statusLabel}
        </span>
      </div>

      <div className={styles.target}>
        <span className={styles.targetLabel}>Target</span>
        <span className={styles.targetValue}>{market.targetValue.toLocaleString()}</span>
      </div>

      <div className={styles.stats}>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Odds</span>
          <span className={styles.statValue}>{oddsDisplay}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Deadline</span>
          <span className={styles.statValue}>Block #{market.deadline.toLocaleString()}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Liquidity</span>
          <span className={styles.statValue}>{formatAmount(totalLiquidity)}</span>
        </div>
      </div>

      <div className={styles.footer}>
        <div className={styles.bar}>
          <div className={styles.barLabel}>YES</div>
          <div className={styles.barTrack}>
            {totalLiquidity > 0n && (
              <div
                className={styles.barFill}
                style={{
                  width: `${Number((market.matchedYes * 100n) / totalLiquidity)}%`,
                }}
              />
            )}
          </div>
          <div className={styles.barLabel}>NO</div>
        </div>
        <div className={styles.barAmounts}>
          <span className={styles.yesAmt}>{formatAmount(market.matchedYes)}</span>
          <span className={styles.noAmt}>{formatAmount(market.matchedNo)}</span>
        </div>
      </div>
    </div>
  );
}
