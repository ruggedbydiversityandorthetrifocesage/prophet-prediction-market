/**
 * Settler configuration — loaded from environment variables.
 * Set SETTLER_WIF, POT_WALLET_WIF, and contract addresses in .env
 */
export const CONFIG = {
  // Wallet credentials
  SETTLER_WIF: process.env.SETTLER_WIF || '',
  POT_WALLET_WIF: process.env.POT_WALLET_WIF || '',

  // Contract addresses
  PROPHET_TOKEN_ADDRESS: process.env.PROPHET_TOKEN_ADDRESS || '',
  PROPHET_MARKET_ADDRESS: process.env.PROPHET_MARKET_ADDRESS || '',

  // Network
  NETWORK: (process.env.NETWORK || 'testnet') as 'testnet' | 'mainnet',
  RPC_URL: process.env.RPC_URL || 'https://api.opnet.org',

  // Timing
  POLL_INTERVAL_MS: parseInt(process.env.POLL_INTERVAL_MS || '15000'),
  SCAN_LIMIT: parseInt(process.env.SCAN_LIMIT || '100'),
  MIN_BET_SATS: BigInt(process.env.MIN_BET_SATS || '10000'),

  // Contract selectors
  SELECTORS: {
    getMarketCount: '0x6eec7bb3',
    getBetCount: '0xa54753d9',
    getMarket: '0x21ce755d',
    getBet: '0xb52e23a8',
    getPotWallet: '0xa874ff9e',
    matchBets: '0x60f836c1',
    acknowledgeRefund: '0x2adde72f',
    markClaimPaid: '0xd648364a',
    resolve: '0xef0c54b1',
    expireMarket: '0x9200b670',
  },
} as const;
