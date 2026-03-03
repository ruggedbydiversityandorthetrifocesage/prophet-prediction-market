import { ABIDataTypes, BitcoinAbiTypes, OP_NET_ABI } from 'opnet';

export const ProphetMarketEvents = [];

export const ProphetMarketAbi = [
    {
        name: 'createMarket',
        inputs: [
            { name: 'marketType', type: ABIDataTypes.UINT8 },
            { name: 'targetValue', type: ABIDataTypes.UINT256 },
            { name: 'deadlineBlock', type: ABIDataTypes.UINT256 },
            { name: 'oddsMultiplier', type: ABIDataTypes.UINT16 },
        ],
        outputs: [{ name: 'marketId', type: ABIDataTypes.UINT256 }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'placeBet',
        inputs: [
            { name: 'marketId', type: ABIDataTypes.UINT256 },
            { name: 'side', type: ABIDataTypes.BOOL },
            { name: 'betAmount', type: ABIDataTypes.UINT256 },
        ],
        outputs: [{ name: 'betId', type: ABIDataTypes.UINT256 }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'matchBets',
        inputs: [
            { name: 'betIdYes', type: ABIDataTypes.UINT256 },
            { name: 'betIdNo', type: ABIDataTypes.UINT256 },
        ],
        outputs: [{ name: 'success', type: ABIDataTypes.BOOL }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'cancelBet',
        inputs: [
            { name: 'marketId', type: ABIDataTypes.UINT256 },
            { name: 'betId', type: ABIDataTypes.UINT256 },
        ],
        outputs: [{ name: 'success', type: ABIDataTypes.BOOL }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'acknowledgeRefund',
        inputs: [{ name: 'betId', type: ABIDataTypes.UINT256 }],
        outputs: [{ name: 'success', type: ABIDataTypes.BOOL }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'resolve',
        inputs: [
            { name: 'marketId', type: ABIDataTypes.UINT256 },
            { name: 'outcome', type: ABIDataTypes.BOOL },
        ],
        outputs: [{ name: 'success', type: ABIDataTypes.BOOL }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'expireMarket',
        inputs: [{ name: 'marketId', type: ABIDataTypes.UINT256 }],
        outputs: [{ name: 'success', type: ABIDataTypes.BOOL }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'claimPayout',
        inputs: [
            { name: 'marketId', type: ABIDataTypes.UINT256 },
            { name: 'betId', type: ABIDataTypes.UINT256 },
        ],
        outputs: [{ name: 'success', type: ABIDataTypes.BOOL }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'markClaimPaid',
        inputs: [{ name: 'betId', type: ABIDataTypes.UINT256 }],
        outputs: [{ name: 'success', type: ABIDataTypes.BOOL }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'getMarket',
        inputs: [{ name: 'marketId', type: ABIDataTypes.UINT256 }],
        outputs: [{ name: 'data', type: ABIDataTypes.BYTES }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'getBet',
        inputs: [{ name: 'betId', type: ABIDataTypes.UINT256 }],
        outputs: [{ name: 'data', type: ABIDataTypes.BYTES }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'getMarketCount',
        inputs: [],
        outputs: [{ name: 'count', type: ABIDataTypes.UINT256 }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'getBetCount',
        inputs: [],
        outputs: [{ name: 'count', type: ABIDataTypes.UINT256 }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'getPotWallet',
        inputs: [],
        outputs: [{ name: 'address', type: ABIDataTypes.STRING }],
        type: BitcoinAbiTypes.Function,
    },
    ...ProphetMarketEvents,
    ...OP_NET_ABI,
];

export default ProphetMarketAbi;
