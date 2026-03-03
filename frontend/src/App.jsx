import { useState, useEffect, useCallback } from 'react';
import { useWallet } from './hooks/useWallet.js';
import { useMarkets } from './hooks/useMarkets.js';
import { MarketsPage } from './pages/MarketsPage.jsx';
import { MarketDetailPage } from './pages/MarketDetailPage.jsx';
import { CreateMarketPage } from './pages/CreateMarketPage.jsx';
import { MyBetsPage } from './pages/MyBetsPage.jsx';
import { Header } from './components/Header.jsx';
import styles from './App.module.css';

export default function App() {
  const [page, setPage] = useState('markets'); // 'markets' | 'market/:id' | 'create' | 'mybets'
  const [selectedMarketId, setSelectedMarketId] = useState(null);

  const wallet = useWallet();
  const markets = useMarkets(wallet);

  const navigate = useCallback((dest, params = {}) => {
    if (dest === 'market') {
      setSelectedMarketId(params.id);
      setPage('market');
    } else {
      setPage(dest);
      setSelectedMarketId(null);
    }
  }, []);

  return (
    <div className={styles.app}>
      <Header wallet={wallet} navigate={navigate} page={page} />
      <main className={styles.main}>
        {page === 'markets' && (
          <MarketsPage
            wallet={wallet}
            markets={markets}
            navigate={navigate}
          />
        )}
        {page === 'market' && selectedMarketId && (
          <MarketDetailPage
            wallet={wallet}
            marketId={selectedMarketId}
            navigate={navigate}
          />
        )}
        {page === 'create' && (
          <CreateMarketPage
            wallet={wallet}
            navigate={navigate}
          />
        )}
        {page === 'mybets' && (
          <MyBetsPage
            wallet={wallet}
            navigate={navigate}
          />
        )}
      </main>
    </div>
  );
}
