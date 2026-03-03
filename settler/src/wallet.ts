/**
 * Settler wallet — signs OPNet contract transactions using MLDSA.
 * Pattern mirrors RSTMinter.ts in the RS-SDK project.
 *
 * The settler MLDSA hash is hardcoded into the ProphetMarket contract
 * during deployment. Only this wallet can call settler-only methods:
 *   - matchBets()
 *   - acknowledgeRefund()
 *   - markClaimPaid()
 *   - resolve() for Tier 2 markets
 */
import { networks } from '@btc-vision/bitcoin';
import { Wallet } from '@btc-vision/transaction';
import { CONFIG } from './config.js';

let _settlerWallet: Wallet | null = null;
let _potWallet: Wallet | null = null;

function getNetwork() {
  return CONFIG.NETWORK === 'mainnet' ? networks.bitcoin : networks.opnetTestnet;
}

export function getSettlerWallet(): Wallet {
  if (!_settlerWallet) {
    if (!CONFIG.SETTLER_WIF) {
      throw new Error('SETTLER_WIF not configured in .env');
    }
    _settlerWallet = Wallet.fromWif(CONFIG.SETTLER_WIF, getNetwork());
  }
  return _settlerWallet;
}

export function getPotWallet(): Wallet {
  if (!_potWallet) {
    if (!CONFIG.POT_WALLET_WIF) {
      throw new Error('POT_WALLET_WIF not configured in .env');
    }
    _potWallet = Wallet.fromWif(CONFIG.POT_WALLET_WIF, getNetwork());
  }
  return _potWallet;
}

export function getSettlerAddress(): string {
  return getSettlerWallet().p2wpkh;
}

export function getPotWalletAddress(): string {
  return getPotWallet().p2wpkh;
}
