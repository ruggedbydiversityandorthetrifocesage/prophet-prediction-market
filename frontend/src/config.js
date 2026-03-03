// PROPHET Prediction Market — Contract Configuration
// Update these addresses after deployment

export const CONFIG = {
  network: 'testnet', // 'testnet' | 'mainnet'

  // Contract addresses (set after deployment)
  PROPHET_TOKEN_ADDRESS: '', // e.g. 'opt1sq...'
  PROPHET_MARKET_ADDRESS: '', // e.g. 'opt1sq...'

  // Function selectors (from build artifacts)
  SELECTORS: {
    // ProphetMarket
    createMarket: '0x095ce4c9',
    placeBet: '0xe30cedc4',
    matchBets: '0x60f836c1',
    cancelBet: '0xf643c840',
    acknowledgeRefund: '0x2adde72f',
    resolve: '0xef0c54b1',
    expireMarket: '0x9200b670',
    claimPayout: '0x1b99abdc',
    markClaimPaid: '0xd648364a',
    getMarket: '0x21ce755d',
    getBet: '0xb52e23a8',
    getMarketCount: '0x6eec7bb3',
    getBetCount: '0xa54753d9',
    getPotWallet: '0xa874ff9e',
    // PROPHETToken (standard OP20)
    balanceOf: '0x5b46f8f6',
    approve: '0x5f77d36f',
    allowance: '0xd864b7ca',
  },

  // Market type labels
  MARKET_TYPES: {
    0: 'Block Height',
    1: 'MotoSwap TVL',
    2: 'Block Time',
    3: 'TX Count',
  },

  // Market status labels
  MARKET_STATUS: {
    0: 'Open',
    1: 'YES Won',
    2: 'NO Won',
    3: 'Expired',
  },

  // OPNet RPC
  RPC_URL: 'https://api.opnet.org',
};
