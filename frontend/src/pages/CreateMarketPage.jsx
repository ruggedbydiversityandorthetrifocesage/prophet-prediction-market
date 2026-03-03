import { useState } from 'react';
import { CONFIG } from '../config.js';
import { sendInteraction, encodeU8, encodeU256, encodeU16 } from '../lib/opnet.js';
import styles from './CreateMarketPage.module.css';

const MARKET_TYPES = [
  {
    id: 0,
    label: '📦 Block Height',
    description: 'Will OPNet block height reach a specific number?',
    targetPlaceholder: 'e.g. 900000',
    targetLabel: 'Target Block Height',
    tier: 1,
  },
  {
    id: 1,
    label: '💧 MotoSwap TVL',
    description: 'Will MotoSwap TVL reach a specific amount in satoshis?',
    targetPlaceholder: 'e.g. 100000000',
    targetLabel: 'Target TVL (satoshis)',
    tier: 1,
  },
  {
    id: 2,
    label: '⏱ Block Time',
    description: 'Will average block time be above/below a threshold? (Tier 2: settler resolves)',
    targetPlaceholder: 'e.g. 600',
    targetLabel: 'Target Block Time (seconds)',
    tier: 2,
  },
  {
    id: 3,
    label: '🔢 TX Count',
    description: 'Will the next OPNet block have more than N transactions? (Tier 2: settler resolves)',
    targetPlaceholder: 'e.g. 50',
    targetLabel: 'Target TX Count',
    tier: 2,
  },
];

export function CreateMarketPage({ wallet, navigate }) {
  const [marketType, setMarketType] = useState(0);
  const [targetValue, setTargetValue] = useState('');
  const [deadlineBlock, setDeadlineBlock] = useState('');
  const [odds, setOdds] = useState('200'); // 2.00x default
  const [submitting, setSubmitting] = useState(false);
  const [txid, setTxid] = useState(null);
  const [error, setError] = useState(null);

  const selectedType = MARKET_TYPES[marketType];

  async function handleCreate() {
    if (!wallet.connected) return;
    setSubmitting(true);
    setError(null);
    setTxid(null);

    try {
      if (!targetValue) throw new Error('Enter a target value');
      if (!deadlineBlock) throw new Error('Enter a deadline block');
      const oddsNum = parseInt(odds);
      if (isNaN(oddsNum) || oddsNum < 110 || oddsNum > 1000) {
        throw new Error('Odds must be between 110 and 1000 (1.10x to 10.00x)');
      }

      const args =
        encodeU8(marketType) +
        encodeU256(BigInt(targetValue)) +
        encodeU256(BigInt(deadlineBlock)) +
        encodeU16(oddsNum);

      const txResult = await sendInteraction(
        CONFIG.PROPHET_MARKET_ADDRESS,
        CONFIG.PROPHET_MARKET_PUBKEY || '',
        CONFIG.SELECTORS.createMarket,
        args
      );
      setTxid(txResult);
    } catch (e) {
      setError(e.message || 'Transaction failed');
    } finally {
      setSubmitting(false);
    }
  }

  if (!wallet.connected) {
    return (
      <div className={styles.noWallet}>
        <p>Connect your wallet to create a market.</p>
        <button className={styles.connectBtn} onClick={wallet.connect}>
          Connect Wallet
        </button>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <button className={styles.back} onClick={() => navigate('markets')}>
          ← Back to Markets
        </button>
        <h1 className={styles.title}>Create Market</h1>
        <p className={styles.subtitle}>
          Propose an on-chain metric market. You'll burn{' '}
          <strong>100 PROPHET</strong> tokens as a creation fee.
        </p>
      </div>

      <div className={styles.form}>
        {/* Market Type */}
        <div className={styles.field}>
          <label className={styles.label}>Market Type</label>
          <div className={styles.typeGrid}>
            {MARKET_TYPES.map((t) => (
              <button
                key={t.id}
                className={`${styles.typeBtn} ${marketType === t.id ? styles.typeActive : ''}`}
                onClick={() => setMarketType(t.id)}
              >
                <div className={styles.typeName}>{t.label}</div>
                <div className={styles.typeDesc}>{t.description}</div>
                {t.tier === 2 && (
                  <div className={styles.tierBadge}>Settler-resolved</div>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Target Value */}
        <div className={styles.field}>
          <label className={styles.label}>{selectedType.targetLabel}</label>
          <input
            type="number"
            className={styles.input}
            value={targetValue}
            onChange={(e) => setTargetValue(e.target.value)}
            placeholder={selectedType.targetPlaceholder}
          />
        </div>

        {/* Deadline Block */}
        <div className={styles.field}>
          <label className={styles.label}>Deadline Block</label>
          <input
            type="number"
            className={styles.input}
            value={deadlineBlock}
            onChange={(e) => setDeadlineBlock(e.target.value)}
            placeholder="OPNet block height deadline"
          />
          <div className={styles.fieldHint}>
            Market accepts bets until this block. Can be expired after if unresolved.
          </div>
        </div>

        {/* Odds */}
        <div className={styles.field}>
          <label className={styles.label}>Odds Multiplier</label>
          <div className={styles.oddsRow}>
            <input
              type="number"
              className={styles.input}
              value={odds}
              min={110}
              max={1000}
              onChange={(e) => setOdds(e.target.value)}
            />
            <span className={styles.oddsDisplay}>
              = {(parseInt(odds) / 100).toFixed(2)}x payout
            </span>
          </div>
          <div className={styles.fieldHint}>
            In basis points: 200 = 2.00x payout. Range: 110–1000.
          </div>
        </div>

        {/* Preview */}
        <div className={styles.preview}>
          <div className={styles.previewTitle}>Market Preview</div>
          <div className={styles.previewRow}>
            <span>Type:</span> <strong>{selectedType.label}</strong>
          </div>
          <div className={styles.previewRow}>
            <span>Question:</span>{' '}
            <strong>
              Will {selectedType.targetLabel.toLowerCase()} reach {targetValue || '?'}?
            </strong>
          </div>
          <div className={styles.previewRow}>
            <span>Deadline:</span> <strong>Block #{deadlineBlock || '?'}</strong>
          </div>
          <div className={styles.previewRow}>
            <span>Winner Payout:</span>{' '}
            <strong>{odds ? (parseInt(odds) / 100).toFixed(2) : '?'}x bet amount</strong>
          </div>
          <div className={styles.previewRow}>
            <span>Creation Fee:</span> <strong>100 PROPHET (burned)</strong>
          </div>
        </div>

        {error && <div className={styles.error}>{error}</div>}

        {txid && (
          <div className={styles.success}>
            ✓ Market created! Tx: {txid.slice(0, 20)}...
            <button className={styles.viewBtn} onClick={() => navigate('markets')}>
              View Markets →
            </button>
          </div>
        )}

        <button
          className={styles.submitBtn}
          onClick={handleCreate}
          disabled={submitting || !targetValue || !deadlineBlock}
        >
          {submitting ? 'Creating...' : 'Create Market'}
        </button>
      </div>
    </div>
  );
}
