/**
 * Contract interaction helpers for the ProphetMarket settler.
 * Uses the OPNet getContract/simulate/sendTransaction pattern.
 *
 * CRITICAL: All sendTransaction calls must use:
 *   linkMLDSAPublicKeyToAddress: false
 * to avoid "Can not reassign existing MLDSA key" revert.
 */
import { getContract, IContract } from 'opnet';
import { networks } from '@btc-vision/bitcoin';
import { CONFIG } from './config.js';
import { getSettlerWallet } from './wallet.js';
import { callContract, encodeU256, encodeBool } from './rpc.js';

function getNetwork() {
  return CONFIG.NETWORK === 'mainnet' ? networks.bitcoin : networks.opnetTestnet;
}

/**
 * Send a signed transaction to ProphetMarket via OPNet SDK.
 */
async function sendContractTx(
  selector: string,
  encodedArgs: string
): Promise<string> {
  const wallet = getSettlerWallet();
  const network = getNetwork();

  const contract: IContract = await getContract(
    CONFIG.PROPHET_MARKET_ADDRESS,
    network,
    CONFIG.RPC_URL
  );

  const calldata = selector.replace('0x', '') + encodedArgs;

  // Simulate first
  const simulation = await contract.simulate(
    '0x' + calldata,
    { from: wallet.p2wpkh }
  );
  if (!simulation.success) {
    throw new Error(`Simulation failed: ${simulation.error || 'unknown'}`);
  }

  // Send with settler signing
  const receipt = await contract.sendTransaction(
    '0x' + calldata,
    {
      signer: wallet.keypair,
      mldsaSigner: wallet.mldsaKeypair,
      linkMLDSAPublicKeyToAddress: false, // CRITICAL — see note above
      feeRate: 20,
    }
  );

  return receipt.txid ?? receipt.hash ?? receipt.id ?? 'unknown';
}

// ─── Settler actions ──────────────────────────────────────────────────────────

/**
 * Match two bets (YES betId + NO betId on the same market).
 */
export async function matchBets(betIdYes: number, betIdNo: number): Promise<string> {
  console.log(`[matchBets] Matching YES#${betIdYes} with NO#${betIdNo}`);
  const args = encodeU256(betIdYes) + encodeU256(betIdNo);
  return sendContractTx(CONFIG.SELECTORS.matchBets, args);
}

/**
 * Acknowledge that a cancelled bet's BTC refund has been sent.
 */
export async function acknowledgeRefund(betId: number): Promise<string> {
  console.log(`[acknowledgeRefund] Bet #${betId}`);
  const args = encodeU256(betId);
  return sendContractTx(CONFIG.SELECTORS.acknowledgeRefund, args);
}

/**
 * Mark a winning bet claim as paid (after BTC sent from pot wallet).
 */
export async function markClaimPaid(betId: number): Promise<string> {
  console.log(`[markClaimPaid] Bet #${betId}`);
  const args = encodeU256(betId);
  return sendContractTx(CONFIG.SELECTORS.markClaimPaid, args);
}

/**
 * Resolve a Tier 2 market (BLOCK_TIME or TX_COUNT) with the settler key.
 */
export async function resolveMarket(marketId: number, outcome: boolean): Promise<string> {
  console.log(`[resolveMarket] Market #${marketId}, outcome=${outcome ? 'YES' : 'NO'}`);
  const args = encodeU256(marketId) + encodeBool(outcome);
  return sendContractTx(CONFIG.SELECTORS.resolve, args);
}

/**
 * Get the pot wallet address from the contract.
 */
export async function getPotWalletFromContract(): Promise<string> {
  const hex = await callContract(
    CONFIG.PROPHET_MARKET_ADDRESS,
    CONFIG.SELECTORS.getPotWallet,
    ''
  );
  // Decode UTF-8 string from hex
  const bytes = Buffer.from(hex, 'hex');
  return bytes.toString('utf8');
}
