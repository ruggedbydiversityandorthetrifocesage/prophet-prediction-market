import { useState, useCallback, useEffect } from 'react';

/**
 * useWallet — wraps the OP_WALLET browser extension (window.opnet).
 * Pattern mirrors the RST claim page (index.ts in rs-sdk).
 */
export function useWallet() {
  const [connected, setConnected] = useState(false);
  const [address, setAddress] = useState(null);
  const [publicKey, setPublicKey] = useState(null);
  const [tweakedPubKey, setTweakedPubKey] = useState(null);
  const [error, setError] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [prophetBalance, setProphetBalance] = useState(null);

  const hasWallet = typeof window !== 'undefined' && !!window.opnet;

  const connect = useCallback(async () => {
    if (!window.opnet) {
      setError('OP_WALLET not detected. Install it from opnet.org');
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      const accounts = await window.opnet.requestAccounts();
      if (!accounts || accounts.length === 0) {
        throw new Error('No accounts returned');
      }
      const addr = accounts[0];
      setAddress(addr);

      // Get public key info
      const info = await window.opnet.getPublicKey();
      setPublicKey(info?.publicKey || null);
      setTweakedPubKey(info?.tweakedPublicKey || null);
      setConnected(true);
    } catch (e) {
      setError(e.message || 'Connection failed');
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setConnected(false);
    setAddress(null);
    setPublicKey(null);
    setTweakedPubKey(null);
    setProphetBalance(null);
  }, []);

  // Subscribe to account changes
  useEffect(() => {
    if (!window.opnet) return;
    const handler = (accounts) => {
      if (!accounts || accounts.length === 0) {
        disconnect();
      } else {
        setAddress(accounts[0]);
      }
    };
    window.opnet?.on?.('accountsChanged', handler);
    return () => window.opnet?.off?.('accountsChanged', handler);
  }, [disconnect]);

  return {
    hasWallet,
    connected,
    address,
    publicKey,
    tweakedPubKey,
    error,
    connecting,
    prophetBalance,
    setProphetBalance,
    connect,
    disconnect,
  };
}
