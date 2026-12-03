// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IFeeSplitter} from "./ZeravynFeeSlot.sol";
import {ILaunchRouter} from "./ZeravynBurner.sol";

interface ICreatorToken {
    function balanceOf(address) external view returns (uint256);
    function totalSupply() external view returns (uint256);
    function burn(uint256 amount) external;
    function hook() external view returns (address);
    function creator() external view returns (address);
}

interface IBurnerFactory {
    function keeper() external view returns (address);
    function router() external view returns (ILaunchRouter);
}

/// @title ZeravynLaunchBurner
/// @notice Buyback and burn for a token launched on ZERAVYN, chosen by its creator at launch. The launch names this
///         contract's address in the token's creator-fee split before it exists; once the token is live, anyone may
///         deploy it at that address through the factory, which binds it to the token's split for good. From then on,
///         once an hour at most, it collects its share of the creator fee in HYPE, buys the token in its own Montra
///         pool and burns every token bought, in the same transaction.
///
///         What is enforced here: HYPE can leave only through that buy (there is no withdrawal, for anyone); the pool is
///         the one whose key hashes to the split's poolId; the token's creator must be this burner's owner; each run
///         spends at most maxPerRun (never above 50 HYPE); the caller sets the minimum tokens it accepts, so a run that
///         would be sandwiched reverts. The creator's own tokens are never touched: only tokens this contract buys
///         are burned.
contract ZeravynLaunchBurner {
    address public factory;
    address public owner;
    IFeeSplitter public splitter;
    ICreatorToken public token;
    bytes32 public poolId;
    uint16 public shareBps;
    ILaunchRouter.PoolKey internal _key;

    uint256 public maxPerRun;
    uint256 public constant HARD_CAP = 50 ether;
    uint256 public constant DEFAULT_MAX = 5 ether;
    uint256 public constant INTERVAL = 1 hours;
    uint24 internal constant DYNAMIC_FEE = 0x800000;

    uint256 public lastRun;
    uint256 public runs;
    uint256 public totalCollected;
    uint256 public totalSpent;
    uint256 public totalBurned;

    event Bound(address indexed splitter, address indexed token, address indexed owner, bytes32 poolId, uint16 shareBps);
    event Collected(uint256 amount, uint256 totalCollected);
    event BuybackBurn(uint256 indexed run, uint256 hypeIn, uint256 tokensBurned, uint256 totalSpent, uint256 totalBurned, uint256 supplyAfter);
    event MaxPerRunSet(uint256 maxPerRun);

    error AlreadyInitialized();
    error NotFactory();
    error NotRunner();
    error NotOwner();
    error NotNativeQuote();
    error NotARecipient();
    error NotTheCreator();
    error BadPoolKey();
    error TooSoon(uint256 nextRunAt);
    error OverCap();
    error NothingToSpend();

    /// The implementation itself can never be initialized; clones start empty.
    constructor() { owner = address(1); }

    receive() external payable {}

    function initialize(address owner_, IFeeSplitter splitter_, int24 tickSpacing) external {
        if (owner != address(0)) revert AlreadyInitialized();
        factory = msg.sender;
        owner = owner_;
        if (splitter_.quote() != address(0)) revert NotNativeQuote();
        address[] memory r = splitter_.recipients();
        uint16[] memory s = splitter_.shares();
        uint16 mine;
        for (uint256 i; i < r.length; ++i) if (r[i] == address(this)) mine = s[i];
        if (mine == 0) revert NotARecipient();
        ICreatorToken t = ICreatorToken(splitter_.token());
        if (t.creator() != owner_) revert NotTheCreator();
        ILaunchRouter.PoolKey memory k = ILaunchRouter.PoolKey(address(0), address(t), DYNAMIC_FEE, tickSpacing, t.hook());
        if (keccak256(abi.encode(k)) != splitter_.poolId()) revert BadPoolKey();
        splitter = splitter_;
        token = t;
        poolId = splitter_.poolId();
        shareBps = mine;
        _key = k;
        maxPerRun = DEFAULT_MAX;
        emit Bound(address(splitter_), address(t), owner_, poolId, mine);
        emit MaxPerRunSet(DEFAULT_MAX);
    }

    function poolKey() external view returns (ILaunchRouter.PoolKey memory) { return _key; }
    function keeper() public view returns (address) { return IBurnerFactory(factory).keeper(); }

    /// Move this burner's share of the fees from the split into this contract. Anyone may call it; HYPE only lands here.
    function collect() public returns (uint256 got) {
        try splitter.distribute() {} catch {}
        uint256 o = splitter.owed(address(this));
        if (o == 0) return 0;
        uint256 before = address(this).balance;
        splitter.collect(address(this), o);
        got = address(this).balance - before;
        totalCollected += got;
        emit Collected(got, totalCollected);
    }

    /// The hourly run, by ZERAVYN's keeper or by the token's creator: collect, buy with what this contract holds (at
    /// most maxPerRun), burn all of it. minOutPerHype is the floor in token wei per 1 HYPE, from a live quote.
    function run(uint256 minOutPerHype) external returns (uint256 burned) {
        if (msg.sender != keeper() && msg.sender != owner) revert NotRunner();
        if (block.timestamp < lastRun + INTERVAL) revert TooSoon(lastRun + INTERVAL);
        lastRun = block.timestamp;
        collect();
        uint256 amountIn = address(this).balance;
        if (amountIn > maxPerRun) amountIn = maxPerRun;
        if (amountIn == 0) revert NothingToSpend();
        uint256 minOut = amountIn * minOutPerHype / 1 ether;
        if (minOut > type(uint128).max) revert OverCap();
        IBurnerFactory(factory).router().swapExactIn{value: amountIn}(ILaunchRouter.ExactIn({
            key: _key, zeroForOne: true, amountIn: uint128(amountIn), minAmountOut: uint128(minOut), recipient: address(this), deadline: block.timestamp
        }));
        burned = token.balanceOf(address(this));
        token.burn(burned);
        totalSpent += amountIn;
        totalBurned += burned;
        emit BuybackBurn(++runs, amountIn, burned, totalSpent, totalBurned, token.totalSupply());
    }

    /// The creator may change the per-run cap, never above HARD_CAP. It cannot take any HYPE out.
    function setMaxPerRun(uint256 m) external {
        if (msg.sender != owner) revert NotOwner();
        if (m > HARD_CAP || m == 0) revert OverCap();
        maxPerRun = m;
        emit MaxPerRunSet(m);
    }
}

/// @title ZeravynBurnerFactory
/// @notice Makes buyback-and-burn contracts for tokens launched on ZERAVYN. A burner's address depends only on its owner
///         (the token's creator) and a salt, so the launch can name it in the creator-fee split before it exists.
///         deploy() is open to anyone: the burner it makes checks that it really is in the split and that the token's
///         creator is its owner, so it can only ever serve the token it was named for.
contract ZeravynBurnerFactory {
    address public immutable implementation;
    ILaunchRouter public immutable router;
    address public admin;
    address public pendingAdmin;
    address public keeper;

    address[] public burners;
    mapping(address => address) public burnerOfToken;

    event BurnerDeployed(address indexed burner, address indexed token, address indexed owner, bytes32 salt, address splitter, uint16 shareBps);
    event KeeperSet(address indexed keeper);
    event AdminProposed(address indexed admin);
    event AdminAccepted(address indexed admin);

    error NotAdmin();
    error ZeroAddress();
    error CloneFailed();
    error AlreadyDeployed(address burner);

    constructor(ILaunchRouter router_, address admin_, address keeper_) {
        if (address(router_) == address(0) || admin_ == address(0) || keeper_ == address(0)) revert ZeroAddress();
        implementation = address(new ZeravynLaunchBurner());
        router = router_;
        admin = admin_;
        keeper = keeper_;
        emit AdminAccepted(admin_);
        emit KeeperSet(keeper_);
    }

    function burnerCount() external view returns (uint256) { return burners.length; }

    function _salt(address owner, bytes32 salt) internal pure returns (bytes32) { return keccak256(abi.encode(owner, salt)); }

    /// Where the burner for (owner, salt) lives, deployed or not.
    function predict(address owner, bytes32 salt) public view returns (address predicted) {
        bytes32 s = _salt(owner, salt);
        address impl = implementation;
        assembly ("memory-safe") {
            let ptr := mload(0x40)
            mstore(add(ptr, 0x38), address())
            mstore(add(ptr, 0x24), 0x5af43d82803e903d91602b57fd5bf3ff)
            mstore(add(ptr, 0x14), impl)
            mstore(ptr, 0x3d602d80600a3d3981f3363d3d373d3d3d363d73)
            mstore(add(ptr, 0x58), s)
            mstore(add(ptr, 0x78), keccak256(add(ptr, 0x0c), 0x37))
            predicted := and(keccak256(add(ptr, 0x43), 0x55), 0xffffffffffffffffffffffffffffffffffffffff)
        }
    }

    /// Deploy the burner named in a live token's split and bind it. Anyone may call it.
    function deploy(address owner, bytes32 salt, IFeeSplitter splitter, int24 tickSpacing) external returns (address burner) {
        address at = predict(owner, salt);
        if (at.code.length != 0) revert AlreadyDeployed(at);
        bytes32 s = _salt(owner, salt);
        address impl = implementation;
        assembly ("memory-safe") {
            mstore(0x00, or(shr(0xe8, shl(0x60, impl)), 0x3d602d80600a3d3981f3363d3d373d3d3d363d73000000))
            mstore(0x20, or(shl(0x78, impl), 0x5af43d82803e903d91602b57fd5bf3))
            burner := create2(0, 0x09, 0x37, s)
        }
        if (burner == address(0)) revert CloneFailed();
        ZeravynLaunchBurner b = ZeravynLaunchBurner(payable(burner));
        b.initialize(owner, splitter, tickSpacing);
        burners.push(burner);
        burnerOfToken[address(b.token())] = burner;
        emit BurnerDeployed(burner, address(b.token()), owner, salt, address(splitter), b.shareBps());
    }

    function setKeeper(address k) external {
        if (msg.sender != admin) revert NotAdmin();
        if (k == address(0)) revert ZeroAddress();
        keeper = k;
        emit KeeperSet(k);
    }

    function proposeAdmin(address a) external {
        if (msg.sender != admin) revert NotAdmin();
        pendingAdmin = a;
        emit AdminProposed(a);
    }

    function acceptAdmin() external {
        if (msg.sender != pendingAdmin || msg.sender == address(0)) revert NotAdmin();
        admin = msg.sender;
        pendingAdmin = address(0);
        emit AdminAccepted(msg.sender);
    }
}
