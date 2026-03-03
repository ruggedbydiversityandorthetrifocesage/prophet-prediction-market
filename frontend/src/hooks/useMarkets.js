import { useState, useEffect, useCallback, useRef } from 'react';
import { CONFIG } from '../config.js';
import { callContract, decodeMarket } from '../lib/opnet.js';

/**
 * useMarkets — fetches all markets from the ProphetMarket contract.
 * Polls every 30s for new markets.
 */
export function useMarkets(wallet) {
  const [markets, setMarkets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const timerRef = useRef(null);

  const fetchMarkets = useCallback(async () => {
    if (!CONFIG.PROPHET_MARKET_ADDRESS) {
      setError('Contract not deployed yet — update CONFIG with address');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // Get total market count
      const countHex = await callContract(
        CONFIG.PROPHET_MARKET_ADDRESS,
        CONFIG.SELECTORS.getMarketCount,
        ''
      );
      const count = parseInt(countHex, 16);

      // Fetch each market in parallel (up to 20)
      const ids = Array.from({ length: Math.min(count, 50) }, (_, i) => count - i).filter(id => id > 0);
      const fetched = await Promise.all(
        ids.map(async (id) => {
          try {
            const hex = await callContract(
              CONFIG.PROPHET_MARKET_ADDRESS,
              CONFIG.SELECTORS.getMarket,
              padU256(id)
            );
            return decodeMarket(id, hex);
          } catch {
            return null;
          }
        })
      );
      setMarkets(fetched.filter(Boolean));
    } catch (e) {
      setError(e.message || 'Failed to fetch markets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMarkets();
    timerRef.current = setInterval(fetchMarkets, 30_000);
    return () => clearInterval(timerRef.current);
  }, [fetchMarkets]);

  return { markets, loading, error, refresh: fetchMarkets };
}

function padU256(n) {
  return n.toString(16).padStart(64, '0');
}
