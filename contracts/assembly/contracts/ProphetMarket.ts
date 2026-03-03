import { u256 } from '@btc-vision/as-bignum/assembly';
import {
    OP_NET,
    Blockchain,
    Calldata,
    BytesWriter,
    SafeMath,
    Revert,
    StoredU256,
    StoredAddress,
    StoredString,
    StoredMapU256,
    encodeSelector,
    Address,
} from '@btc-vision/btc-runtime/runtime';

// ─── Market / Bet Status Enums ────────────────────────────────────────────────

// Market types
const MARKET_TYPE_BLOCK_HEIGHT: u256 = u256.Zero;       // Tier 1: in-contract
const MARKET_TYPE_MOTOSWAP_TVL: u256 = u256.One;        // Tier 1: in-contract cross-call
const MARKET_TYPE_BLOCK_TIME: u256 = u256.fromU32(2);   // Tier 2: settler key
const MARKET_TYPE_TX_COUNT: u256 = u256.fromU32(3);     // Tier 2: settler key

// Market status
const MARKET_STATUS_OPEN: u256 = u256.Zero;
const MARKET_STATUS_YES: u256 = u256.One;
const MARKET_STATUS_NO: u256 = u256.fromU32(2);
const MARKET_STATUS_EXPIRED: u256 = u256.fromU32(3);

// Bet status
const BET_STATUS_QUEUED: u256 = u256.Zero;
const BET_STATUS_MATCHED: u256 = u256.One;
const BET_STATUS_CANCELLED: u256 = u256.fromU32(2);
const BET_STATUS_CLAIM_PENDING: u256 = u256.fromU32(3);
const BET_STATUS_PAID: u256 = u256.fromU32(4);
const BET_STATUS_REFUNDED: u256 = u256.fromU32(5);

// Sides
const SIDE_NO: u256 = u256.Zero;
const SIDE_YES: u256 = u256.One;

// ─── Storage Pointer Allocation ───────────────────────────────────────────────
// OP_NET base uses no pointers (no Blockchain.nextPointer calls).
// All pointers below are ProphetMarket-specific.

// Single-value slots
const marketCounterPointer: u16 = Blockchain.nextPointer;        // 1
const betCounterPointer: u16 = Blockchain.nextPointer;           // 2
const prophetTokenAddrPointer: u16 = Blockchain.nextPointer;     // 3
const settlerHashPointer: u16 = Blockchain.nextPointer;          // 4
const potWalletPointer: u16 = Blockchain.nextPointer;            // 5
const marketCreationFeePointer: u16 = Blockchain.nextPointer;    // 6
const settlementBurnAmountPointer: u16 = Blockchain.nextPointer; // 7

// Market fields — keyed by marketId (u256 → u256)
const mktCreatorPointer: u16 = Blockchain.nextPointer;           // 8
const mktTypePointer: u16 = Blockchain.nextPointer;              // 9
const mktTargetPointer: u16 = Blockchain.nextPointer;            // 10
const mktDeadlinePointer: u16 = Blockchain.nextPointer;          // 11
const mktOddsPointer: u16 = Blockchain.nextPointer;              // 12
const mktStatusPointer: u16 = Blockchain.nextPointer;            // 13
const mktMatchedYesPointer: u16 = Blockchain.nextPointer;        // 14
const mktMatchedNoPointer: u16 = Blockchain.nextPointer;         // 15
const mktCreatedBlockPointer: u16 = Blockchain.nextPointer;      // 16

// Bet fields — keyed by betId (u256 → u256)
const betMarketIdPointer: u16 = Blockchain.nextPointer;          // 17
const betBettorPointer: u16 = Blockchain.nextPointer;            // 18
const betSidePointer: u16 = Blockchain.nextPointer;              // 19
const betAmountPointer: u16 = Blockchain.nextPointer;            // 20
const betStatusPointer: u16 = Blockchain.nextPointer;            // 21

/**
 * ProphetMarket — On-chain prediction market on OPNet.
 *
 * Architecture:
 *   - OPNet contracts CANNOT hold or send BTC (they are witnesses, not custodians)
 *   - BTC bets flow through a settler-managed pot wallet (same pattern as RST grantClaim)
 *   - This contract tracks market state, bet records, and authorization; BTC flows off-chain
 *
 * Market types:
 *   - BLOCK_HEIGHT (0): Oracle-free. Contract reads Blockchain.blockNumber.
 *   - MOTOSWAP_TVL (1): Oracle-free. Contract cross-calls MotoSwap pool.
 *   - BLOCK_TIME (2): Settler provides outcome with permissioned key.
 *   - TX_COUNT (3): Settler provides outcome with permissioned key.
 *
 * Deployment calldata (in order):
 *   1. prophetTokenAddress (Address) — PROPHET OP20 token contract address
 *   2. settlerMLDSAHash (Address) — SHA256 of settler MLDSA pubkey (same as RST minter)
 *   3. potWalletAddress (string) — BTC address of pot wallet (e.g. "opt1p...")
 *   4. marketCreationFee (u256) — PROPHET tokens burned per market creation (default: 100e18)
 *   5. settlementBurnAmount (u256) — PROPHET tokens burned per market resolution (default: 10e18)
 */
export class ProphetMarket extends OP_NET {
    // Single values
    private readonly marketCounter: StoredU256;
    private readonly betCounter: StoredU256;
    private readonly prophetTokenAddr: StoredAddress;
    private readonly settlerHash: StoredAddress;
    private readonly potWalletStr: StoredString;
    private readonly creationFee: StoredU256;
    private readonly settleBurnAmount: StoredU256;

    // Market fields (u256 map: marketId → field value)
    private readonly mktCreator: StoredMapU256;
    private readonly mktType: StoredMapU256;
    private readonly mktTarget: StoredMapU256;
    private readonly mktDeadline: StoredMapU256;
    private readonly mktOdds: StoredMapU256;
    private readonly mktStatus: StoredMapU256;
    private readonly mktMatchedYes: StoredMapU256;
    private readonly mktMatchedNo: StoredMapU256;
    private readonly mktCreatedBlock: StoredMapU256;

    // Bet fields (u256 map: betId → field value)
    private readonly betMarketId: StoredMapU256;
    private readonly betBettor: StoredMapU256;
    private readonly betSide: StoredMapU256;
    private readonly betAmount: StoredMapU256;
    private readonly betStatus: StoredMapU256;

    public constructor() {
        super();

        this.marketCounter = new StoredU256(marketCounterPointer, new Uint8Array(30));
        this.betCounter = new StoredU256(betCounterPointer, new Uint8Array(30));
        this.prophetTokenAddr = new StoredAddress(prophetTokenAddrPointer);
        this.settlerHash = new StoredAddress(settlerHashPointer);
        this.potWalletStr = new StoredString(potWalletPointer);
        this.creationFee = new StoredU256(marketCreationFeePointer, new Uint8Array(30));
        this.settleBurnAmount = new StoredU256(settlementBurnAmountPointer, new Uint8Array(30));

        this.mktCreator = new StoredMapU256(mktCreatorPointer);
        this.mktType = new StoredMapU256(mktTypePointer);
        this.mktTarget = new StoredMapU256(mktTargetPointer);
        this.mktDeadline = new StoredMapU256(mktDeadlinePointer);
        this.mktOdds = new StoredMapU256(mktOddsPointer);
        this.mktStatus = new StoredMapU256(mktStatusPointer);
        this.mktMatchedYes = new StoredMapU256(mktMatchedYesPointer);
        this.mktMatchedNo = new StoredMapU256(mktMatchedNoPointer);
        this.mktCreatedBlock = new StoredMapU256(mktCreatedBlockPointer);

        this.betMarketId = new StoredMapU256(betMarketIdPointer);
        this.betBettor = new StoredMapU256(betBettorPointer);
        this.betSide = new StoredMapU256(betSidePointer);
        this.betAmount = new StoredMapU256(betAmountPointer);
        this.betStatus = new StoredMapU256(betStatusPointer);
    }

    public override onDeployment(calldata: Calldata): void {
        this.prophetTokenAddr.value = calldata.readAddress();
        this.settlerHash.value = calldata.readAddress();
        this.potWalletStr.value = calldata.readStringWithLength();
        this.creationFee.value = calldata.readU256();
        this.settleBurnAmount.value = calldata.readU256();
    }

    // ─── Market Creation ──────────────────────────────────────────────────────

    /**
     * Create a new prediction market.
     *
     * Requires: caller has approved ProphetMarket for >= MARKET_CREATION_FEE PROPHET tokens.
     * The creation fee is burned from the creator's balance via cross-contract call.
     *
     * @param marketType     0=BLOCK_HEIGHT, 1=MOTOSWAP_TVL, 2=BLOCK_TIME, 3=TX_COUNT
     * @param targetValue    The target metric value (block number, TVL in sats, etc.)
     * @param deadlineBlock  OPNet block height after which no bets accepted and market can expire
     * @param oddsMultiplier Payout multiplier in basis points (200 = 2.00x, 150 = 1.50x)
     * @returns              New market ID
     */
    @method(
        { name: 'marketType', type: ABIDataTypes.UINT8 },
        { name: 'targetValue', type: ABIDataTypes.UINT256 },
        { name: 'deadlineBlock', type: ABIDataTypes.UINT256 },
        { name: 'oddsMultiplier', type: ABIDataTypes.UINT16 },
    )
    @returns({ name: 'marketId', type: ABIDataTypes.UINT256 })
    @emit('MarketCreated')
    public createMarket(calldata: Calldata): BytesWriter {
        const marketType: u8 = calldata.readU8();
        const targetValue = calldata.readU256();
        const deadlineBlock = calldata.readU256();
        const oddsMultiplier: u16 = calldata.readU16();

        // Validate inputs
        if (marketType > 3) {
            throw new Revert('Invalid market type');
        }
        if (u256.le(deadlineBlock, Blockchain.block.numberU256)) {
            throw new Revert('Deadline must be in the future');
        }
        if (oddsMultiplier < 110 || oddsMultiplier > 1000) {
            throw new Revert('Odds multiplier out of range (110-1000 basis points)');
        }

        const creator = Blockchain.tx.sender;

        // Burn creation fee from creator via PROPHET token cross-contract call
        const fee = this.creationFee.value;
        if (u256.gt(fee, u256.Zero)) {
            this._burnFromCreator(creator, fee);
        }

        // Assign new market ID
        const marketId = SafeMath.add(this.marketCounter.value, u256.One);
        this.marketCounter.value = marketId;

        // Store market fields
        this.mktCreator.set(marketId, u256.fromUint8ArrayBE(creator as Uint8Array));
        this.mktType.set(marketId, u256.fromU32(<u32>marketType));
        this.mktTarget.set(marketId, targetValue);
        this.mktDeadline.set(marketId, deadlineBlock);
        this.mktOdds.set(marketId, u256.fromU32(oddsMultiplier));
        this.mktStatus.set(marketId, MARKET_STATUS_OPEN);
        this.mktMatchedYes.set(marketId, u256.Zero);
        this.mktMatchedNo.set(marketId, u256.Zero);
        this.mktCreatedBlock.set(marketId, Blockchain.block.numberU256);

        const w = new BytesWriter(32);
        w.writeU256(marketId);
        return w;
    }

    // ─── Bet Placement ────────────────────────────────────────────────────────

    /**
     * Place a bet on a market.
     *
     * The transaction MUST include a Bitcoin output of >= betAmount sats to the pot wallet address.
     * The contract verifies this output exists before recording the bet.
     *
     * @param marketId   Target market ID
     * @param side       true = YES, false = NO
     * @param betAmount  Amount in satoshis
     * @returns          New bet ID
     */
    @method(
        { name: 'marketId', type: ABIDataTypes.UINT256 },
        { name: 'side', type: ABIDataTypes.BOOL },
        { name: 'betAmount', type: ABIDataTypes.UINT256 },
    )
    @returns({ name: 'betId', type: ABIDataTypes.UINT256 })
    @emit('BetPlaced')
    public placeBet(calldata: Calldata): BytesWriter {
        const marketId = calldata.readU256();
        const side = calldata.readBoolean();
        const betAmount = calldata.readU256();

        // Validate market is open and before deadline
        this._requireOpen(marketId);
        if (u256.ge(Blockchain.block.numberU256, this.mktDeadline.get(marketId))) {
            throw new Revert('Market deadline passed');
        }

        // betAmount must be > 0
        if (u256.eq(betAmount, u256.Zero)) {
            throw new Revert('Bet amount must be greater than zero');
        }

        // Verify BTC output to pot wallet in this transaction
        this._verifyBTCOutput(betAmount);

        // Record bet
        const betId = SafeMath.add(this.betCounter.value, u256.One);
        this.betCounter.value = betId;

        this.betMarketId.set(betId, marketId);
        this.betBettor.set(betId, u256.fromUint8ArrayBE(Blockchain.tx.sender as Uint8Array));
        this.betSide.set(betId, side ? SIDE_YES : SIDE_NO);
        this.betAmount.set(betId, betAmount);
        this.betStatus.set(betId, BET_STATUS_QUEUED);

        const w = new BytesWriter(32);
        w.writeU256(betId);
        return w;
    }

    // ─── Match Bets (settler-only) ────────────────────────────────────────────

    /**
     * Mark two bets as matched (called by settler after off-chain matching).
     * YES and NO bets must be on the same market with compatible amounts.
     */
    @method(
        { name: 'betIdYes', type: ABIDataTypes.UINT256 },
        { name: 'betIdNo', type: ABIDataTypes.UINT256 },
    )
    @returns({ name: 'success', type: ABIDataTypes.BOOL })
    @emit('BetsMatched')
    public matchBets(calldata: Calldata): BytesWriter {
        this._requireSettler();

        const betIdYes = calldata.readU256();
        const betIdNo = calldata.readU256();

        // Validate both bets exist, are QUEUED, on the same market, correct sides
        const mktYes = this.betMarketId.get(betIdYes);
        const mktNo = this.betMarketId.get(betIdNo);
        if (!u256.eq(mktYes, mktNo)) {
            throw new Revert('Bets are on different markets');
        }
        if (!u256.eq(this.betSide.get(betIdYes), SIDE_YES)) {
            throw new Revert('betIdYes must be a YES bet');
        }
        if (!u256.eq(this.betSide.get(betIdNo), SIDE_NO)) {
            throw new Revert('betIdNo must be a NO bet');
        }
        if (!u256.eq(this.betStatus.get(betIdYes), BET_STATUS_QUEUED)) {
            throw new Revert('YES bet not in QUEUED status');
        }
        if (!u256.eq(this.betStatus.get(betIdNo), BET_STATUS_QUEUED)) {
            throw new Revert('NO bet not in QUEUED status');
        }

        const marketId = mktYes;
        this._requireOpen(marketId);

        // Verify amounts match
        const amtYes = this.betAmount.get(betIdYes);
        const amtNo = this.betAmount.get(betIdNo);
        if (!u256.eq(amtYes, amtNo)) {
            throw new Revert('Bet amounts must match for P2P pairing');
        }

        // Mark as matched
        this.betStatus.set(betIdYes, BET_STATUS_MATCHED);
        this.betStatus.set(betIdNo, BET_STATUS_MATCHED);

        // Update market totals
        this.mktMatchedYes.set(marketId, SafeMath.add(this.mktMatchedYes.get(marketId), amtYes));
        this.mktMatchedNo.set(marketId, SafeMath.add(this.mktMatchedNo.get(marketId), amtNo));

        const w = new BytesWriter(1);
        w.writeBoolean(true);
        return w;
    }

    // ─── Cancel Bet ───────────────────────────────────────────────────────────

    /**
     * Cancel an unmatched bet. The contract marks it cancelled; the settler sends the BTC refund.
     */
    @method(
        { name: 'marketId', type: ABIDataTypes.UINT256 },
        { name: 'betId', type: ABIDataTypes.UINT256 },
    )
    @returns({ name: 'success', type: ABIDataTypes.BOOL })
    @emit('BetCancelled')
    public cancelBet(calldata: Calldata): BytesWriter {
        const marketId = calldata.readU256();
        const betId = calldata.readU256();

        // Only the bettor can cancel
        const bettorStored = this.betBettor.get(betId);
        const callerU256 = u256.fromUint8ArrayBE(Blockchain.tx.sender as Uint8Array);
        if (!u256.eq(bettorStored, callerU256)) {
            throw new Revert('Only the bettor can cancel');
        }
        // Verify bet belongs to this market
        if (!u256.eq(this.betMarketId.get(betId), marketId)) {
            throw new Revert('Bet does not belong to this market');
        }
        // Bet must be unmatched
        if (!u256.eq(this.betStatus.get(betId), BET_STATUS_QUEUED)) {
            throw new Revert('Only QUEUED bets can be cancelled');
        }

        this.betStatus.set(betId, BET_STATUS_CANCELLED);

        const w = new BytesWriter(1);
        w.writeBoolean(true);
        return w;
    }

    // ─── Acknowledge Refund (settler-only) ────────────────────────────────────

    /**
     * Called by settler after sending the BTC refund for a cancelled bet.
     */
    @method({ name: 'betId', type: ABIDataTypes.UINT256 })
    @returns({ name: 'success', type: ABIDataTypes.BOOL })
    @emit('RefundConfirmed')
    public acknowledgeRefund(calldata: Calldata): BytesWriter {
        this._requireSettler();

        const betId = calldata.readU256();
        if (!u256.eq(this.betStatus.get(betId), BET_STATUS_CANCELLED)) {
            throw new Revert('Bet must be in CANCELLED status');
        }
        this.betStatus.set(betId, BET_STATUS_REFUNDED);

        const w = new BytesWriter(1);
        w.writeBoolean(true);
        return w;
    }

    // ─── Market Resolution ────────────────────────────────────────────────────

    /**
     * Resolve a market.
     *
     * Tier 1 (BLOCK_HEIGHT, MOTOSWAP_TVL): Anyone can call. Contract verifies in-contract.
     *   - `outcome` param is IGNORED for Tier 1 — contract determines outcome from chain state.
     *
     * Tier 2 (BLOCK_TIME, TX_COUNT): Only the settler can call.
     *   - `outcome` param specifies the outcome (true=YES, false=NO).
     *
     * On resolution: burns SETTLEMENT_BURN_AMOUNT PROPHET from this contract's balance.
     */
    @method(
        { name: 'marketId', type: ABIDataTypes.UINT256 },
        { name: 'outcome', type: ABIDataTypes.BOOL },
    )
    @returns({ name: 'success', type: ABIDataTypes.BOOL })
    @emit('MarketResolved')
    public resolve(calldata: Calldata): BytesWriter {
        const marketId = calldata.readU256();
        const outcome = calldata.readBoolean();

        this._requireOpen(marketId);

        const marketType = this.mktType.get(marketId);
        const targetValue = this.mktTarget.get(marketId);
        const deadlineBlock = this.mktDeadline.get(marketId);

        let resolvedYes: bool = false;

        if (u256.eq(marketType, MARKET_TYPE_BLOCK_HEIGHT)) {
            // Tier 1: verify in-contract via Blockchain.block.numberU256
            const currentBlock = Blockchain.block.numberU256;
            if (u256.ge(currentBlock, targetValue)) {
                resolvedYes = true;
            } else if (u256.gt(currentBlock, deadlineBlock)) {
                resolvedYes = false; // deadline passed, target not hit → NO wins
            } else {
                throw new Revert('Block height target not yet reached and deadline not passed');
            }
        } else if (u256.eq(marketType, MARKET_TYPE_MOTOSWAP_TVL)) {
            // Tier 1: cross-call MotoSwap pool to get TVL
            const tvl = this._getMotoSwapTVL();
            if (u256.ge(tvl, targetValue)) {
                resolvedYes = true;
            } else if (u256.gt(Blockchain.block.numberU256, deadlineBlock)) {
                resolvedYes = false;
            } else {
                throw new Revert('MotoSwap TVL target not yet reached and deadline not passed');
            }
        } else if (u256.eq(marketType, MARKET_TYPE_BLOCK_TIME) || u256.eq(marketType, MARKET_TYPE_TX_COUNT)) {
            // Tier 2: requires settler authorization
            this._requireSettler();
            resolvedYes = outcome;
        } else {
            throw new Revert('Unknown market type');
        }

        // Set market status
        this.mktStatus.set(marketId, resolvedYes ? MARKET_STATUS_YES : MARKET_STATUS_NO);

        // Burn settlement PROPHET from this contract's balance
        this._burnSettlement();

        const w = new BytesWriter(1);
        w.writeBoolean(true);
        return w;
    }

    // ─── Expire Market ────────────────────────────────────────────────────────

    /**
     * Expire a market that passed its deadline without resolving.
     * Anyone can call. Allows bettors to request refunds from settler.
     */
    @method({ name: 'marketId', type: ABIDataTypes.UINT256 })
    @returns({ name: 'success', type: ABIDataTypes.BOOL })
    @emit('MarketExpired')
    public expireMarket(calldata: Calldata): BytesWriter {
        const marketId = calldata.readU256();

        this._requireOpen(marketId);

        if (u256.lt(Blockchain.block.numberU256, this.mktDeadline.get(marketId))) {
            throw new Revert('Deadline has not passed yet');
        }

        this.mktStatus.set(marketId, MARKET_STATUS_EXPIRED);

        const w = new BytesWriter(1);
        w.writeBoolean(true);
        return w;
    }

    // ─── Claim Payout ─────────────────────────────────────────────────────────

    /**
     * Claim payout for a winning bet.
     * The contract marks the bet as CLAIM_PENDING; the settler sends BTC from pot wallet.
     */
    @method(
        { name: 'marketId', type: ABIDataTypes.UINT256 },
        { name: 'betId', type: ABIDataTypes.UINT256 },
    )
    @returns({ name: 'success', type: ABIDataTypes.BOOL })
    @emit('ClaimPending')
    public claimPayout(calldata: Calldata): BytesWriter {
        const marketId = calldata.readU256();
        const betId = calldata.readU256();

        // Verify market is resolved (YES or NO)
        const status = this.mktStatus.get(marketId);
        if (!u256.eq(status, MARKET_STATUS_YES) && !u256.eq(status, MARKET_STATUS_NO)) {
            throw new Revert('Market not yet resolved');
        }

        // Verify caller is the bettor
        const callerU256 = u256.fromUint8ArrayBE(Blockchain.tx.sender as Uint8Array);
        if (!u256.eq(this.betBettor.get(betId), callerU256)) {
            throw new Revert('Caller is not the bettor');
        }

        // Verify bet belongs to this market
        if (!u256.eq(this.betMarketId.get(betId), marketId)) {
            throw new Revert('Bet does not belong to this market');
        }

        // Verify bet was matched
        if (!u256.eq(this.betStatus.get(betId), BET_STATUS_MATCHED)) {
            throw new Revert('Bet was not matched');
        }

        // Verify bettor is on the winning side
        const betSide = this.betSide.get(betId);
        const winSide = u256.eq(status, MARKET_STATUS_YES) ? SIDE_YES : SIDE_NO;
        if (!u256.eq(betSide, winSide)) {
            throw new Revert('Bet is on the losing side');
        }

        // Mark as claim pending (settler will send BTC payout)
        this.betStatus.set(betId, BET_STATUS_CLAIM_PENDING);

        const w = new BytesWriter(1);
        w.writeBoolean(true);
        return w;
    }

    // ─── Mark Claim Paid (settler-only) ───────────────────────────────────────

    /**
     * Called by settler after BTC payout has been sent to the winner.
     */
    @method({ name: 'betId', type: ABIDataTypes.UINT256 })
    @returns({ name: 'success', type: ABIDataTypes.BOOL })
    @emit('ClaimPaid')
    public markClaimPaid(calldata: Calldata): BytesWriter {
        this._requireSettler();

        const betId = calldata.readU256();
        if (!u256.eq(this.betStatus.get(betId), BET_STATUS_CLAIM_PENDING)) {
            throw new Revert('Bet must be in CLAIM_PENDING status');
        }
        this.betStatus.set(betId, BET_STATUS_PAID);

        const w = new BytesWriter(1);
        w.writeBoolean(true);
        return w;
    }

    // ─── View Methods ─────────────────────────────────────────────────────────

    /**
     * Get market details.
     * Returns: creator (address 32b), type (u8), targetValue (u256), deadline (u256),
     *          odds (u16), status (u8), totalMatchedYes (u256), totalMatchedNo (u256)
     */
    @method({ name: 'marketId', type: ABIDataTypes.UINT256 })
    @returns({ name: 'data', type: ABIDataTypes.BYTES })
    public getMarket(calldata: Calldata): BytesWriter {
        const marketId = calldata.readU256();
        const w = new BytesWriter(32 + 1 + 32 + 32 + 2 + 1 + 32 + 32); // 164 bytes
        w.writeAddress(this._u256ToAddress(this.mktCreator.get(marketId)));
        w.writeU8(<u8>this.mktType.get(marketId).lo1);
        w.writeU256(this.mktTarget.get(marketId));
        w.writeU256(this.mktDeadline.get(marketId));
        w.writeU16(<u16>this.mktOdds.get(marketId).lo1);
        w.writeU8(<u8>this.mktStatus.get(marketId).lo1);
        w.writeU256(this.mktMatchedYes.get(marketId));
        w.writeU256(this.mktMatchedNo.get(marketId));
        return w;
    }

    /**
     * Get bet details.
     * Returns: bettor (address 32b), marketId (u256), side (bool), amount (u256), status (u8)
     */
    @method({ name: 'betId', type: ABIDataTypes.UINT256 })
    @returns({ name: 'data', type: ABIDataTypes.BYTES })
    public getBet(calldata: Calldata): BytesWriter {
        const betId = calldata.readU256();
        const w = new BytesWriter(32 + 32 + 1 + 32 + 1); // 98 bytes
        w.writeAddress(this._u256ToAddress(this.betBettor.get(betId)));
        w.writeU256(this.betMarketId.get(betId));
        w.writeBoolean(!u256.eq(this.betSide.get(betId), SIDE_NO));
        w.writeU256(this.betAmount.get(betId));
        w.writeU8(u8(this.betStatus.get(betId).lo1));
        return w;
    }

    /**
     * Get current market counter (total markets created).
     */
    @method()
    @returns({ name: 'count', type: ABIDataTypes.UINT256 })
    public getMarketCount(_: Calldata): BytesWriter {
        const w = new BytesWriter(32);
        w.writeU256(this.marketCounter.value);
        return w;
    }

    /**
     * Get current bet counter (total bets placed).
     */
    @method()
    @returns({ name: 'count', type: ABIDataTypes.UINT256 })
    public getBetCount(_: Calldata): BytesWriter {
        const w = new BytesWriter(32);
        w.writeU256(this.betCounter.value);
        return w;
    }

    /**
     * Get pot wallet address.
     */
    @method()
    @returns({ name: 'address', type: ABIDataTypes.STRING })
    public getPotWallet(_: Calldata): BytesWriter {
        const addr = this.potWalletStr.value;
        const addrBytes = String.UTF8.encode(addr);
        const w = new BytesWriter(addrBytes.byteLength);
        w.writeBytes(Uint8Array.wrap(addrBytes));
        return w;
    }

    // ─── Internal Helpers ─────────────────────────────────────────────────────

    private _requireOpen(marketId: u256): void {
        if (!u256.eq(this.mktStatus.get(marketId), MARKET_STATUS_OPEN)) {
            throw new Revert('Market is not open');
        }
        if (u256.eq(marketId, u256.Zero) || u256.gt(marketId, this.marketCounter.value)) {
            throw new Revert('Market does not exist');
        }
    }

    private _requireSettler(): void {
        const caller = Blockchain.tx.sender;
        const settler = this.settlerHash.value;
        if (this.settlerHash.isDead()) {
            throw new Revert('No settler configured');
        }
        if (!(caller == settler)) {
            throw new Revert('Only settler can call this method');
        }
    }

    /**
     * Verify the current transaction has a Bitcoin output of >= betAmount sats to the pot wallet.
     * OPNet contracts are witnesses, not custodians — we verify outputs, not custody funds.
     */
    private _verifyBTCOutput(betAmount: u256): void {
        const potAddr = this.potWalletStr.value;
        const outputs = Blockchain.tx.outputs;
        let totalToPot: u64 = 0;

        for (let i = 0; i < outputs.length; i++) {
            const output = outputs[i];
            if (output.hasTo && output.to == potAddr) {
                totalToPot += output.value;
            }
        }

        // betAmount is in sats (u256), compare to u64 total
        // If betAmount fits in u64 (lo1 only, all high words zero), compare directly
        // Otherwise it's definitely more than what could fit in u64
        if (betAmount.lo2 > 0 || betAmount.hi1 > 0 || betAmount.hi2 > 0 || betAmount.lo1 > totalToPot) {
            throw new Revert('Insufficient BTC output to pot wallet in this transaction');
        }
    }

    /**
     * Cross-contract call to PROPHET token to burn creation fee from creator.
     * Caller must have pre-approved this contract for the fee amount.
     */
    private _burnFromCreator(creator: Address, fee: u256): void {
        const selector = encodeSelector('burnFrom(address,uint256)');
        const cd = new BytesWriter(4 + 32 + 32);
        cd.writeSelector(selector);
        cd.writeAddress(creator);
        cd.writeU256(fee);
        Blockchain.call(this.prophetTokenAddr.value, cd);
    }

    /**
     * Cross-contract call to PROPHET token to burn settlement amount from this contract's balance.
     * This contract must hold PROPHET tokens (funded by deployer post-deploy).
     */
    private _burnSettlement(): void {
        const burnAmt = this.settleBurnAmount.value;
        if (u256.eq(burnAmt, u256.Zero)) return;

        const selector = encodeSelector('burn(uint256)');
        const cd = new BytesWriter(4 + 32);
        cd.writeSelector(selector);
        cd.writeU256(burnAmt);
        Blockchain.call(this.prophetTokenAddr.value, cd, false); // don't stop on failure (burn is non-critical)
    }

    /**
     * Cross-contract call to MotoSwap NativeSwap pool to get total reserves as TVL proxy.
     * Pool address: 4397befe4e067390596b3c296e77fe86589487bf3bf3f0a9a93ce794e2d78fb5
     */
    private _getMotoSwapTVL(): u256 {
        // Build calldata for getReserves() on MotoSwap NativeSwap pool
        const motoSwapPoolAddr = new Address([
            0x43, 0x97, 0xbe, 0xfe, 0x4e, 0x06, 0x73, 0x90,
            0x59, 0x6b, 0x3c, 0x29, 0x6e, 0x77, 0xfe, 0x86,
            0x58, 0x94, 0x87, 0xbf, 0x3b, 0xf3, 0xf0, 0xa9,
            0xa9, 0x3c, 0xe7, 0x94, 0xe2, 0xd7, 0x8f, 0xb5,
        ]);

        const selector = encodeSelector('getReserves()');
        const cd = new BytesWriter(4);
        cd.writeSelector(selector);

        const result = Blockchain.call(motoSwapPoolAddr, cd, false);
        if (!result.success) {
            return u256.Zero; // If call fails, TVL is 0
        }

        // Read two u256 values (reserve0 and reserve1) and sum them as TVL
        const reserve0 = result.data.readU256();
        const reserve1 = result.data.readU256();
        return SafeMath.add(reserve0, reserve1);
    }

    /**
     * Convert a u256 (stored address bytes) back to Address.
     */
    private _u256ToAddress(value: u256): Address {
        const bytes = value.toUint8Array(true);
        const arr = new Array<u8>(32);
        for (let i = 0; i < 32; i++) {
            arr[i] = bytes[i];
        }
        return new Address(arr);
    }
}
