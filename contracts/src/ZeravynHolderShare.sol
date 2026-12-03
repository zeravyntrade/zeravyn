// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ZeravynFeeSlot} from "./ZeravynFeeSlot.sol";

/// @title ZeravynHolderShare
/// @notice $ZERAV's holder slot: 15% of the creator fee, paid in HYPE to holders worth at least $25, once an hour.
///
///         How a round works, and what is enforced here rather than promised:
///         1. startRound: the keeper declares the round's eligible balance (the sum of the balances it will pay), the
///            minimum balance in tokens that $25 came to at the price it used, and that price. The budget is fixed
///            here, from the HYPE this contract holds: nobody picks it.
///         2. pay (one or more batches): each holder's share is budget × their balance ÷ the declared total, with the
///            balance read from the token right now, on chain. Addresses must come in strictly increasing order across
///            the whole round, so nobody is paid twice; a balance under the round's minimum is skipped; the token's
///            own excluded addresses (pool, hook, burn address) and the addresses the admin excluded are skipped; and
///            the balances paid can never add up to more than the declared total, so a round can never pay out more
///            than its budget. A wallet that refuses the push keeps its share here to claim.
///         3. finishRound: whatever was not paid stays for the next round.
///
///         There is no function that sends HYPE anywhere else. Who is on the list (worth $25 at this check and the one
///         before) is worked out by the keeper from public data; every round and every payment is an event, so anyone
///         can check the list against the holders at that block.
contract ZeravynHolderShare is ZeravynFeeSlot {
    struct Round {
        uint256 budget;
        uint256 declaredTotal;
        uint256 minBalance;
        uint256 paidBalance;
        uint256 paidAmount;
        uint64 startedAt;
        uint32 holders;
        uint32 paidCount;
        address last;
        bool open;
    }

    mapping(uint256 => Round) public rounds;
    uint256 public roundCount;
    /// Shares a push could not deliver (a contract, or a wallet that refused it), claimable by their owner.
    mapping(address => uint256) public claimable;
    uint256 public totalClaimable;
    uint256 public totalPaid;
    mapping(address => bool) public excluded;

    /// Gas a push may use: enough for a plain wallet or a smart-account wallet's receive, too little to do much else.
    uint256 internal constant PUSH_GAS = 30_000;
    uint256 public constant MIN_USD = 25;

    event RoundStarted(uint256 indexed round, uint256 budget, uint256 declaredTotal, uint256 minBalance, uint32 holders, uint256 priceUsdE18, uint256 hypeUsdE8);
    event Paid(uint256 indexed round, address indexed holder, uint256 balance, uint256 amount, bool pushed);
    event Skipped(uint256 indexed round, address indexed holder, uint256 balance, uint8 reason);
    event RoundFinished(uint256 indexed round, uint32 paidCount, uint256 paidAmount, uint256 carriedOver);
    event Claimed(address indexed holder, address to, uint256 amount);
    event Excluded(address indexed account, bool excluded);

    error RoundOpen();
    error NoOpenRound();
    error NotIncreasing();
    error OverDeclared();
    error NothingToClaim();
    error BadRound();

    constructor(address admin_, address keeper_) ZeravynFeeSlot(admin_, keeper_) {}

    /// HYPE in this contract that belongs to the next round (not owed to anyone yet).
    function available() public view returns (uint256) {
        uint256 b = address(this).balance;
        return b > totalClaimable ? b - totalClaimable : 0;
    }

    function startRound(uint256 declaredTotal, uint256 minBalance, uint32 holders, uint256 priceUsdE18, uint256 hypeUsdE8) external onlyKeeper bound returns (uint256 id) {
        if (roundCount > 0 && rounds[roundCount].open) revert RoundOpen();
        if (declaredTotal == 0 || minBalance == 0 || holders == 0) revert BadRound();
        _paced();
        collect();
        id = ++roundCount;
        Round storage r = rounds[id];
        r.budget = available();
        r.declaredTotal = declaredTotal;
        r.minBalance = minBalance;
        r.holders = holders;
        r.startedAt = uint64(block.timestamp);
        r.open = true;
        emit RoundStarted(id, r.budget, declaredTotal, minBalance, holders, priceUsdE18, hypeUsdE8);
    }

    function pay(address[] calldata batch) external onlyKeeper {
        uint256 id = roundCount;
        Round storage r = rounds[id];
        if (!r.open) revert NoOpenRound();
        address last = r.last;
        uint256 paidBalance = r.paidBalance;
        uint256 paidAmount = r.paidAmount;
        uint32 paidCount = r.paidCount;
        for (uint256 i; i < batch.length; ++i) {
            address h = batch[i];
            if (h <= last) revert NotIncreasing();
            last = h;
            uint256 bal = token.balanceOf(h);
            if (excluded[h] || token.isExcluded(h)) { emit Skipped(id, h, bal, 1); continue; }
            if (bal < r.minBalance) { emit Skipped(id, h, bal, 2); continue; }
            paidBalance += bal;
            if (paidBalance > r.declaredTotal) revert OverDeclared();
            uint256 amt = r.budget * bal / r.declaredTotal;
            if (amt == 0) { emit Skipped(id, h, bal, 3); continue; }
            paidAmount += amt;
            paidCount++;
            // pushed to every wallet, smart-account wallets (EIP-7702) and contract wallets included, with a gas cap; only a
            // wallet that refuses it keeps its share here to claim. pay() is keeper-only, so a recipient cannot call back in.
            (bool pushed, ) = h.call{value: amt, gas: PUSH_GAS}("");
            if (!pushed) { claimable[h] += amt; totalClaimable += amt; }
            emit Paid(id, h, bal, amt, pushed);
        }
        r.last = last;
        r.paidBalance = paidBalance;
        r.paidAmount = paidAmount;
        r.paidCount = paidCount;
    }

    /// Close the round; anything unpaid stays for the next. The admin may also close a round the keeper left open.
    function finishRound() external {
        if (msg.sender != keeper && msg.sender != admin) revert NotKeeper();
        Round storage r = rounds[roundCount];
        if (!r.open) revert NoOpenRound();
        r.open = false;
        totalPaid += r.paidAmount;
        emit RoundFinished(roundCount, r.paidCount, r.paidAmount, r.budget - r.paidAmount);
    }

    /// A share that could not be pushed: its owner takes it, to any address.
    function claim(address to) external returns (uint256 amt) {
        amt = claimable[msg.sender];
        if (amt == 0) revert NothingToClaim();
        claimable[msg.sender] = 0;
        totalClaimable -= amt;
        (bool ok, ) = to.call{value: amt}("");
        require(ok, "send failed");
        emit Claimed(msg.sender, to, amt);
    }

    /// Wallets that are not holders in the ordinary sense (the team's fee wallets, the burner, this contract): listed
    /// in public, each change an event.
    function setExcluded(address account, bool on) external onlyAdmin {
        excluded[account] = on;
        emit Excluded(account, on);
    }
}
