// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ZeravynFeeSlot, IFeeSplitter} from "./ZeravynFeeSlot.sol";

interface ILaunchRouter {
    struct PoolKey { address currency0; address currency1; uint24 fee; int24 tickSpacing; address hooks; }
    struct ExactIn { PoolKey key; bool zeroForOne; uint128 amountIn; uint128 minAmountOut; address recipient; uint256 deadline; }
    function swapExactIn(ExactIn calldata s) external payable returns (uint256 amountOut);
}

/// @title ZeravynBurner
/// @notice $ZERAV's buyback-and-burn slot: 5% of the creator fee. Once an hour the keeper spends the HYPE this slot has
///         collected on $ZERAV in its own Montra pool and burns every token bought, in the same transaction. HYPE can
///         leave this contract only through that buy; there is no withdrawal. The pool is checked against the
///         splitter's poolId, so the buy cannot be pointed at any other pool. Each run is capped, so one call cannot
///         move the price far, and the keeper sets the minimum it accepts, so a run that would be sandwiched reverts.
contract ZeravynBurner is ZeravynFeeSlot {
    ILaunchRouter public immutable router;
    ILaunchRouter.PoolKey internal _key;

    /// HYPE spent per run is at most this. The admin can lower or raise it, never above HARD_CAP.
    uint256 public maxPerRun;
    uint256 public constant HARD_CAP = 50 ether;
    /// Montra pools of launch tokens carry the dynamic-fee flag.
    uint24 internal constant DYNAMIC_FEE = 0x800000;

    uint256 public totalSpent;
    uint256 public totalBurned;
    uint256 public runs;

    event BuybackBurn(uint256 indexed run, uint256 hypeIn, uint256 tokensBurned, uint256 totalSpent, uint256 totalBurned, uint256 supplyAfter);
    event MaxPerRunSet(uint256 maxPerRun);

    error BadPoolKey();
    error OverCap();
    error NothingToSpend();

    constructor(address admin_, address keeper_, ILaunchRouter router_, uint256 maxPerRun_) ZeravynFeeSlot(admin_, keeper_) {
        if (address(router_) == address(0)) revert ZeroAddress();
        if (maxPerRun_ > HARD_CAP) revert OverCap();
        router = router_;
        maxPerRun = maxPerRun_;
        emit MaxPerRunSet(maxPerRun_);
    }

    /// Bind to the splitter and fix the pool key; the key must hash to the splitter's poolId.
    function bindPool(IFeeSplitter splitter_, int24 tickSpacing) external onlyAdmin {
        _bind(splitter_);
        ILaunchRouter.PoolKey memory k = ILaunchRouter.PoolKey(address(0), address(token), DYNAMIC_FEE, tickSpacing, token.hook());
        if (keccak256(abi.encode(k)) != poolId) revert BadPoolKey();
        _key = k;
    }

    error UseBindPool();
    /// bind() alone would leave the pool key unset: only bindPool() binds this contract.
    function bind(IFeeSplitter) public view override onlyAdmin { revert UseBindPool(); }

    function poolKey() external view returns (ILaunchRouter.PoolKey memory) { return _key; }

    /// The hourly run: collect, buy $ZERAV with up to maxPerRun HYPE (and never more than this contract holds), burn
    /// all of it. minOut is the keeper's floor from a live quote; the swap reverts below it.
    function buybackAndBurn(uint256 amountIn, uint256 minOut) external onlyKeeper bound returns (uint256 burned) {
        if (_key.hooks == address(0)) revert NotBound();
        _paced();
        collect();
        if (amountIn > maxPerRun) revert OverCap();
        if (amountIn == 0 || amountIn > address(this).balance) revert NothingToSpend();
        if (minOut > type(uint128).max) revert OverCap();
        router.swapExactIn{value: amountIn}(ILaunchRouter.ExactIn({
            key: _key, zeroForOne: true, amountIn: uint128(amountIn), minAmountOut: uint128(minOut), recipient: address(this), deadline: block.timestamp
        }));
        burned = token.balanceOf(address(this));
        token.burn(burned);
        totalSpent += amountIn;
        totalBurned += burned;
        emit BuybackBurn(++runs, amountIn, burned, totalSpent, totalBurned, token.totalSupply());
    }

    function setMaxPerRun(uint256 m) external onlyAdmin {
        if (m > HARD_CAP) revert OverCap();
        maxPerRun = m;
        emit MaxPerRunSet(m);
    }
}
