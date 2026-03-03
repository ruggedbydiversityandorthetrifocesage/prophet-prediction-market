import { u256 } from '@btc-vision/as-bignum/assembly';
import {
    OP20,
    OP20InitParameters,
    Blockchain,
    Calldata,
    BytesWriter,
    SafeMath,
    Revert,
} from '@btc-vision/btc-runtime/runtime';

/**
 * PROPHETToken — OP20 token for the PROPHET prediction market.
 *
 * Supply: 1,000,000 PROPHET (18 decimals), all minted to deployer on deployment.
 * Deployer transfers 500,000 to the ProphetMarket contract post-deploy for settlement burns.
 *
 * Burn mechanics:
 *   - burn(amount)     — any holder burns their own tokens
 *   - burnFrom(from, amount) — spender burns on behalf of `from` using allowance
 *     Called by ProphetMarket.createMarket() to burn the market creation fee from the creator.
 *
 * No minting after deployment.
 */
@final
export class PROPHETToken extends OP20 {
    public constructor() {
        super();
    }

    public override onDeployment(_calldata: Calldata): void {
        // 1,000,000 PROPHET with 18 decimals
        const maxSupply: u256 = u256.fromString('1000000000000000000000000');
        const decimals: u8 = 18;
        const name: string = 'PROPHET';
        const symbol: string = 'PROPH';

        this.instantiate(new OP20InitParameters(maxSupply, decimals, name, symbol));

        // Mint entire supply to deployer.
        // Deployer will transfer 500,000 to ProphetMarket contract after deploy.
        this._mint(Blockchain.tx.sender, maxSupply);
    }

    // ─── Burn (self) ──────────────────────────────────────────────────────────

    /**
     * Burn tokens from the caller's own balance.
     * Called by ProphetMarket (via Blockchain.call) to burn its settlement reserve.
     */
    @method({ name: 'amount', type: ABIDataTypes.UINT256 })
    @returns({ name: 'success', type: ABIDataTypes.BOOL })
    @emit('Burned')
    public override burn(calldata: Calldata): BytesWriter {
        const amount = calldata.readU256();
        this._burn(Blockchain.tx.sender, amount);
        return new BytesWriter(0);
    }

    // ─── Burn From (with allowance) ───────────────────────────────────────────

    /**
     * Burn tokens from `from`'s balance, consuming the caller's allowance.
     * Called by ProphetMarket.createMarket() to burn the market creation fee from the creator.
     *
     * Requires: creator has approved ProphetMarket for >= amount before calling createMarket().
     */
    @method(
        { name: 'from', type: ABIDataTypes.ADDRESS },
        { name: 'amount', type: ABIDataTypes.UINT256 },
    )
    @returns({ name: 'success', type: ABIDataTypes.BOOL })
    @emit('Burned')
    public burnFrom(calldata: Calldata): BytesWriter {
        const from = calldata.readAddress();
        const amount = calldata.readU256();

        // Consume allowance — reverts if insufficient
        this._spendAllowance(from, Blockchain.tx.sender, amount);

        // Burn from `from`'s balance
        this._burn(from, amount);

        return new BytesWriter(0);
    }
}
