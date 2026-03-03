import { useState } from 'react';
import { MarketCard } from '../components/MarketCard.jsx';
import { CONFIG } from '../config.js';
import styles from './MarketsPage.module.css';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'expired', label: 'Expired' },
];

const TYPE_FILTERS = [
  { id: 'all', label: 'All Types' },
  { id: '0', label: '📦 Block Height' },
  { id: '1', label: '💧 MotoSwap TVL' },
  { id: '2', label: '⏱ Block Time' },
  { id: '3', label: '🔢 TX Count' },
];

export function MarketsPage({ wallet, markets, navigate }) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const filtered = markets.markets.filter((m) => {
    const statusOk =
      statusFilter === 'all' ||
      (statusFilter === 'open' && m.status === 0) ||
      (statusFilter === 'resolved' && (m.status === 1 || m.status === 2)) ||
      (statusFilter === 'expired' && m.status === 3);
    const typeOk = typeFilter === 'all' || m.type === parseInt(typeFilter);
    return statusOk && typeOk;
  });

  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <div>
          <h1 className={styles.title}>Prediction Markets</h1>
          <p className={styles.subtitle}>
            On-chain metrics only — no external oracles.
          </p>
        </div>
        {wallet.connected && (
          <button
            className={styles.createBtn}
            onClick={() => navigate('create')}
          >
            + Create Market
          </button>
        )}
      </div>

      {!CONFIG.PROPHET_MARKET_ADDRESS && (
        <div className={styles.notice}>
          Contract not yet deployed. Update <code>src/config.js</code> with the contract addresses.
        </div>
      )}

      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          {FILTERS.map((f) => (
            <button
              key={f.id}
              className={`${styles.filterBtn} ${statusFilter === f.id ? styles.active : ''}`}
              onClick={() => setStatusFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className={styles.filterGroup}>
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.id}
              className={`${styles.filterBtn} ${typeFilter === f.id ? styles.active : ''}`}
              onClick={() => setTypeFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {markets.loading && (
        <div className={styles.loading}>Loading markets...</div>
      )}
      {markets.error && (
        <div className={styles.error}>{markets.error}</div>
      )}

      {!markets.loading && filtered.length === 0 && !markets.error && (
        <div className={styles.empty}>
          No markets found.{' '}
          {wallet.connected ? (
            <button className={styles.inlineBtn} onClick={() => navigate('create')}>
              Create the first one →
            </button>
          ) : (
            'Connect your wallet and create one!'
          )}
        </div>
      )}

      <div className={styles.grid}>
        {filtered.map((m) => (
          <MarketCard
            key={m.id}
            market={m}
            onClick={() => navigate('market', { id: m.id })}
          />
        ))}
      </div>
    </div>
  );
}
