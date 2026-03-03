import { Address, AddressMap, ExtendedAddressMap, SchnorrSignature } from '@btc-vision/transaction';
import { CallResult, OPNetEvent, IOP_NETContract } from 'opnet';

// ------------------------------------------------------------------
// Event Definitions
// ------------------------------------------------------------------
export type BurnedEvent = {
    readonly from: Address;
    readonly amount: bigint;
};

// ------------------------------------------------------------------
// Call Results
// ------------------------------------------------------------------

/**
 * @description Represents the result of the burn function call.
 */
export type Burn = CallResult<
    {
        success: boolean;
    },
    OPNetEvent<BurnedEvent>[]
>;

/**
 * @description Represents the result of the burnFrom function call.
 */
export type BurnFrom = CallResult<
    {
        success: boolean;
    },
    OPNetEvent<BurnedEvent>[]
>;

// ------------------------------------------------------------------
// IPROPHETToken
// ------------------------------------------------------------------
export interface IPROPHETToken extends IOP_NETContract {
    burn(amount: bigint): Promise<Burn>;
    burnFrom(from: Address, amount: bigint): Promise<BurnFrom>;
}
