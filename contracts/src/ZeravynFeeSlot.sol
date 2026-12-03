// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// Montra's FeeSplitter (a clone per pool): the hook's creator fees for one pool, split on fixed shares, each recipient
/// collecting its own part. Shares and the pool are fixed at launch; each recipient can only hand on its own slot.
interface IFeeSplitter {
    function recipients() external view returns (address[] memory);
    function shares() external view returns (uint16[] memory);
    function token() external view returns (address);
    function poolId() external view returns (bytes32);
    function quote() external view returns (address);
    function owed(address) external view returns (uint256);
    function distribute() external returns (uint256);
    function collect(address to, uint256 amount) external returns (uint256);
}

interface ILaunchToken {
    function balanceOf(address) external view returns (uint256);
    function totalSupply() external view returns (uint256);
    function burn(uint256 amount) external;
    function hook() external view returns (address);
    function isExcluded(address account) external view returns (bool);
}

/// @title ZeravynFeeSlot
/// @notice One slot of $ZERAV's creator-fee split on Montra (Elysium). It is bound once to the token's FeeSplitter, and
///         only after it has checked that it really is one of that splitter's recipients. Fees arrive in HYPE.
///         There is no function that sends HYPE anywhere except what the slot itself is for (burning, or paying
///         holders), and none that hands the slot on: the share is this contract's for good.
abstract contract ZeravynFeeSlot {
    IFeeSplitter public splitter;
    ILaunchToken public token;
    bytes32 public poolId;
    /// This slot's share of the creator fee, in basis points of the split (read from the splitter at bind).
    uint16 public shareBps;

    address public admin;
    address public pendingAdmin;
    address public keeper;

    uint256 public totalCollected;
    uint256 public lastRun;
    /// The fixed pace: one run an hour, at most.
    uint256 public constant INTERVAL = 1 hours;

    event Bound(address indexed splitter, address indexed token, bytes32 poolId, uint16 shareBps);
    event Collected(uint256 amount, uint256 totalCollected);
    event KeeperSet(address indexed keeper);
    event AdminProposed(address indexed admin);
    event AdminAccepted(address indexed admin);

    error NotAdmin();
    error NotKeeper();
    error AlreadyBound();
    error NotBound();
    error NotARecipient();
    error NotNativeQuote();
    error TooSoon(uint256 nextRunAt);
    error ZeroAddress();

    modifier onlyAdmin() { if (msg.sender != admin) revert NotAdmin(); _; }
    modifier onlyKeeper() { if (msg.sender != keeper) revert NotKeeper(); _; }
    modifier bound() { if (address(splitter) == address(0)) revert NotBound(); _; }

    constructor(address admin_, address keeper_) {
        if (admin_ == address(0) || keeper_ == address(0)) revert ZeroAddress();
        admin = admin_;
        keeper = keeper_;
        emit AdminAccepted(admin_);
        emit KeeperSet(keeper_);
    }

    receive() external payable {}

    /// Bind to the token's FeeSplitter, once. Reverts unless this contract is one of its recipients and the pool is
    /// paired with native HYPE.
    function bind(IFeeSplitter splitter_) public virtual onlyAdmin { _bind(splitter_); }

    function _bind(IFeeSplitter splitter_) internal {
        if (address(splitter) != address(0)) revert AlreadyBound();
        if (splitter_.quote() != address(0)) revert NotNativeQuote();
        address[] memory r = splitter_.recipients();
        uint16[] memory s = splitter_.shares();
        uint16 mine;
        for (uint256 i; i < r.length; ++i) if (r[i] == address(this)) mine = s[i];
        if (mine == 0) revert NotARecipient();
        splitter = splitter_;
        token = ILaunchToken(splitter_.token());
        poolId = splitter_.poolId();
        shareBps = mine;
        emit Bound(address(splitter_), address(token), poolId, mine);
    }

    /// Move this slot's fees from Montra into this contract. Anyone may call it; the HYPE can only land here.
    function collect() public bound returns (uint256 got) {
        try splitter.distribute() {} catch {}
        uint256 o = splitter.owed(address(this));
        if (o == 0) return 0;
        uint256 before = address(this).balance;
        splitter.collect(address(this), o);
        got = address(this).balance - before;
        totalCollected += got;
        emit Collected(got, totalCollected);
    }

    function _paced() internal {
        if (block.timestamp < lastRun + INTERVAL) revert TooSoon(lastRun + INTERVAL);
        lastRun = block.timestamp;
    }

    function setKeeper(address k) external onlyAdmin {
        if (k == address(0)) revert ZeroAddress();
        keeper = k;
        emit KeeperSet(k);
    }

    function proposeAdmin(address a) external onlyAdmin { pendingAdmin = a; emit AdminProposed(a); }

    function acceptAdmin() external {
        if (msg.sender != pendingAdmin || msg.sender == address(0)) revert NotAdmin();
        admin = msg.sender;
        pendingAdmin = address(0);
        emit AdminAccepted(msg.sender);
    }
}
