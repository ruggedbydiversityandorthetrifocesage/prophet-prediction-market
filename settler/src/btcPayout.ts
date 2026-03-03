/**
 * BTC payout from the pot wallet.
 * The pot wallet holds all bet funds in custody.
 * When paying out winners or refunding cancelled bets, this module
 * signs and broadcasts the Bitcoin transaction.
 *
 * Uses the same pattern as RST project for signing BTC outputs.
 */
import { networks } from '@btc-vision/bitcoin';
import { TransactionFactory, Wallet, UTXO } from '@btc-vision/transaction';
import { CONFIG } from './config.js';
import { getPotWallet } from './wallet.js';
import { rpcCall } from './rpc.js';

function getNetwork() {
  return CONFIG.NETWORK === 'mainnet' ? networks.bitcoin : networks.opnetTestnet;
}

/**
 * Send BTC from the pot wallet to a recipient.
 * Returns the broadcast txid.
 */
export async function sendBTCFromPotWallet(
  recipientAddress: string,
  amountSats: bigint
): Promise<string> {
  const wallet = getPotWallet();
  const network = getNetwork();

  // Get UTXOs for the pot wallet
  const utxos = await getPotWalletUTXOs(wallet.p2wpkh);
  if (utxos.length === 0) {
    throw new Error('Pot wallet has no UTXOs');
  }

  // Build the transaction
  const factory = new TransactionFactory();
  const tx = await factory.createBTCTransfer({
    from: wallet.p2wpkh,
    to: recipientAddress,
    amount: amountSats,
    utxos,
    network,
    feeRate: 20,
    signer: wallet.keypair,
  });

  // Broadcast
  const txid = await broadcastTransaction(tx.toHex());
  return txid;
}

/**
 * Get UTXOs for an address from OPNet RPC.
 */
async function getPotWalletUTXOs(address: string): Promise<UTXO[]> {
  const result = await rpcCall('opnet_getUTXOs', [address]) as Array<{
    txid?: string;
    vout?: number;
    value?: number;
    scriptPubKey?: string;
  }>;

  if (!Array.isArray(result)) return [];

  return result.map((u) => ({
    txid: u.txid || '',
    vout: u.vout || 0,
    value: BigInt(Math.round((u.value || 0) * 1e8)),
    scriptPubKey: u.scriptPubKey || '',
  }));
}

/**
 * Broadcast a raw transaction.
 */
async function broadcastTransaction(rawHex: string): Promise<string> {
  const result = await rpcCall('eth_sendRawTransaction', [rawHex]) as string;
  return result;
}
