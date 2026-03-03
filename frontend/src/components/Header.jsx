import styles from './Header.module.css';

const NAV = [
  { id: 'markets', label: 'Markets' },
  { id: 'create', label: 'Create Market' },
  { id: 'mybets', label: 'My Bets' },
];

export function Header({ wallet, navigate, page }) {
  const shortAddr = wallet.address
    ? wallet.address.slice(0, 8) + '...' + wallet.address.slice(-6)
    : null;

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.brand} onClick={() => navigate('markets')}>
          <span className={styles.logo}>⚡</span>
          <span className={styles.name}>PROPHET</span>
          <span className={styles.tagline}>Bitcoin Prediction Markets</span>
        </div>
        <nav className={styles.nav}>
          {NAV.map(({ id, label }) => (
            <button
              key={id}
              className={`${styles.navBtn} ${page === id ? styles.active : ''}`}
              onClick={() => navigate(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className={styles.wallet}>
          {wallet.connected ? (
            <div className={styles.connected}>
              <span className={styles.addr}>{shortAddr}</span>
              <button className={styles.disconnectBtn} onClick={wallet.disconnect}>
                Disconnect
              </button>
            </div>
          ) : (
            <button
              className={styles.connectBtn}
              onClick={wallet.connect}
              disabled={wallet.connecting || !wallet.hasWallet}
            >
              {wallet.connecting
                ? 'Connecting...'
                : wallet.hasWallet
                ? 'Connect Wallet'
                : 'Install OP_WALLET'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
