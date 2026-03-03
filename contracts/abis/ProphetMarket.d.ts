import { Address, AddressMap, ExtendedAddressMap, SchnorrSignature } from '@btc-vision/transaction';
import { CallResult, OPNetEvent, IOP_NETContract } from 'opnet';

// ------------------------------------------------------------------
// Event Definitions
// ------------------------------------------------------------------

// ------------------------------------------------------------------
// Call Results
// ------------------------------------------------------------------

/**
 * @description Represents the result of the createMarket function call.
 */
export type CreateMarket = CallResult<
    {
        marketId: bigint;
    },
    OPNetEvent<MarketCreatedEvent>[]
>;

/**
 * @description Represents the result of the placeBet function call.
 */
export type PlaceBet = CallResult<
    {
        betId: bigint;
    },
    OPNetEvent<BetPlacedEvent>[]
>;

/**
 * @description Represents the result of the matchBets function call.
 */
export type MatchBets = CallResult<
    {
        success: boolean;
    },
    OPNetEvent<BetsMatchedEvent>[]
>;

/**
 * @description Represents the result of the cancelBet function call.
 */
export type CancelBet = CallResult<
    {
        success: boolean;
    },
    OPNetEvent<BetCancelledEvent>[]
>;

/**
 * @description Represents the result of the acknowledgeRefund function call.
 */
export type AcknowledgeRefund = CallResult<
    {
        success: boolean;
    },
    OPNetEvent<RefundConfirmedEvent>[]
>;

/**
 * @description Represents the result of the resolve function call.
 */
export type Resolve = CallResult<
    {
        success: boolean;
    },
    OPNetEvent<MarketResolvedEvent>[]
>;

/**
 * @description Represents the result of the expireMarket function call.
 */
export type ExpireMarket = CallResult<
    {
        success: boolean;
    },
    OPNetEvent<MarketExpiredEvent>[]
>;

/**
 * @description Represents the result of the claimPayout function call.
 */
export type ClaimPayout = CallResult<
    {
        success: boolean;
    },
    OPNetEvent<ClaimPendingEvent>[]
>;

/**
 * @description Represents the result of the markClaimPaid function call.
 */
export type MarkClaimPaid = CallResult<
    {
        success: boolean;
    },
    OPNetEvent<ClaimPaidEvent>[]
>;

/**
 * @description Represents the result of the getMarket function call.
 */
export type GetMarket = CallResult<
    {
        data: Uint8Array;
    },
    OPNetEvent<never>[]
>;

/**
 * @description Represents the result of the getBet function call.
 */
export type GetBet = CallResult<
    {
        data: Uint8Array;
    },
    OPNetEvent<never>[]
>;

/**
 * @description Represents the result of the getMarketCount function call.
 */
export type GetMarketCount = CallResult<
    {
        count: bigint;
    },
    OPNetEvent<never>[]
>;

/**
 * @description Represents the result of the getBetCount function call.
 */
export type GetBetCount = CallResult<
    {
        count: bigint;
    },
    OPNetEvent<never>[]
>;

/**
 * @description Represents the result of the getPotWallet function call.
 */
export type GetPotWallet = CallResult<
    {
        address: string;
    },
    OPNetEvent<never>[]
>;

// ------------------------------------------------------------------
// IProphetMarket
// ------------------------------------------------------------------
export interface IProphetMarket extends IOP_NETContract {
    createMarket(
        marketType: number,
        targetValue: bigint,
        deadlineBlock: bigint,
        oddsMultiplier: number,
    ): Promise<CreateMarket>;
    placeBet(marketId: bigint, side: boolean, betAmount: bigint): Promise<PlaceBet>;
    matchBets(betIdYes: bigint, betIdNo: bigint): Promise<MatchBets>;
    cancelBet(marketId: bigint, betId: bigint): Promise<CancelBet>;
    acknowledgeRefund(betId: bigint): Promise<AcknowledgeRefund>;
    resolve(marketId: bigint, outcome: boolean): Promise<Resolve>;
    expireMarket(marketId: bigint): Promise<ExpireMarket>;
    claimPayout(marketId: bigint, betId: bigint): Promise<ClaimPayout>;
    markClaimPaid(betId: bigint): Promise<MarkClaimPaid>;
    getMarket(marketId: bigint): Promise<GetMarket>;
    getBet(betId: bigint): Promise<GetBet>;
    getMarketCount(): Promise<GetMarketCount>;
    getBetCount(): Promise<GetBetCount>;
    getPotWallet(): Promise<GetPotWallet>;
}
