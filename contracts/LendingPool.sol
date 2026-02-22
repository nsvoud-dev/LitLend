// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "./ltLTC.sol";

/**
 * @title LendingPool
 * @author LitLend
 * @notice ERC-4626 compliant tokenized vault. ltLTC = shares. Dynamic rate: BaseRate + (Utilization/OptimalUtilization)*Slope.
 * @dev All deposit/withdraw/mint/redeem update interest state before execution.
 */
contract LendingPool is ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    IERC20 public immutable asset;
    ltLTC public immutable ltLTCToken;

    uint256 public totalAssetShares;
    uint256 public lastAccrualTimestamp;
    /// @notice For utilization: Utilization = totalBorrowed / totalAssetShares. Updated by owner or future borrower module.
    uint256 public totalBorrowed;

    uint256 public constant BASE_RATE_BPS = 100;
    uint256 public constant OPTIMAL_UTILIZATION_BPS = 8000;
    uint256 public constant SLOPE_BPS = 400;
    uint256 public constant SECONDS_PER_YEAR = 365 days;

    event Deposit(address indexed sender, address indexed owner, uint256 assets, uint256 shares);
    event Withdraw(address indexed sender, address indexed receiver, address indexed owner, uint256 assets, uint256 shares);

    error ZeroAmount();
    error ZeroAddress();
    error LtLTCNotSet();
    error ExceedsMaxDeposit(address receiver, uint256 assets, uint256 max);
    error ExceedsMaxMint(address receiver, uint256 shares, uint256 max);
    error ExceedsMaxWithdraw(address owner, uint256 assets, uint256 max);
    error ExceedsMaxRedeem(address owner, uint256 shares, uint256 max);
    error InsufficientBorrowed();
    error InsufficientLiquidity();

    constructor(address _asset, address _ltLTC, address _owner) Ownable(_owner) {
        if (_asset == address(0) || _ltLTC == address(0)) revert ZeroAddress();
        asset = IERC20(_asset);
        ltLTCToken = ltLTC(_ltLTC);
        lastAccrualTimestamp = block.timestamp;
    }

    function _accrueInterest() internal {
        uint256 total = totalAssetShares;
        if (total == 0) {
            lastAccrualTimestamp = block.timestamp;
            return;
        }
        uint256 elapsed = block.timestamp - lastAccrualTimestamp;
        if (elapsed == 0) return;
        uint256 uBps = (totalBorrowed * 10000) / total;
        if (uBps > OPTIMAL_UTILIZATION_BPS) uBps = OPTIMAL_UTILIZATION_BPS;
        uint256 rateBps = BASE_RATE_BPS + (uBps * SLOPE_BPS) / OPTIMAL_UTILIZATION_BPS;
        totalAssetShares = (total * (10000 + (rateBps * elapsed) / SECONDS_PER_YEAR)) / 10000;
        lastAccrualTimestamp = block.timestamp;
    }

    function utilizationBps() external view returns (uint256) {
        uint256 total = totalAssetShares;
        if (total == 0) return 0;
        uint256 u = (totalBorrowed * 10000) / total;
        return u > 10000 ? 10000 : u;
    }

    function currentRateBps() external view returns (uint256) {
        uint256 total = totalAssetShares;
        if (total == 0) return BASE_RATE_BPS;
        uint256 u = (totalBorrowed * 10000) / total;
        if (u > OPTIMAL_UTILIZATION_BPS) u = OPTIMAL_UTILIZATION_BPS;
        return BASE_RATE_BPS + (u * SLOPE_BPS) / OPTIMAL_UTILIZATION_BPS;
    }

    function totalAssets() public view returns (uint256) {
        uint256 total = totalAssetShares;
        if (total == 0) return 0;
        uint256 elapsed = block.timestamp - lastAccrualTimestamp;
        if (elapsed == 0) return total;
        uint256 u = totalBorrowed == 0 ? 0 : (totalBorrowed * 10000) / total;
        if (u > OPTIMAL_UTILIZATION_BPS) u = OPTIMAL_UTILIZATION_BPS;
        uint256 rateBps = BASE_RATE_BPS + (u * SLOPE_BPS) / OPTIMAL_UTILIZATION_BPS;
        return (total * (10000 + (rateBps * elapsed) / SECONDS_PER_YEAR)) / 10000;
    }

    function convertToShares(uint256 assets) public view returns (uint256) {
        uint256 supply = ltLTCToken.totalSupply();
        uint256 _total = totalAssets();
        if (_total == 0) return assets;
        return (assets * supply) / _total;
    }

    function convertToAssets(uint256 shares) public view returns (uint256) {
        uint256 supply = ltLTCToken.totalSupply();
        if (supply == 0) return 0;
        return (shares * totalAssets()) / supply;
    }

    function maxDeposit(address) public view returns (uint256) { return type(uint256).max; }
    function maxMint(address) public view returns (uint256) { return type(uint256).max; }
    function maxWithdraw(address owner) public view returns (uint256) { return convertToAssets(ltLTCToken.balanceOf(owner)); }
    function maxRedeem(address owner) public view returns (uint256) { return ltLTCToken.balanceOf(owner); }

    function previewDeposit(uint256 assets) public view returns (uint256) { return convertToShares(assets); }
    function previewMint(uint256 shares) public view returns (uint256) {
        uint256 supply = ltLTCToken.totalSupply();
        uint256 _total = totalAssets();
        if (supply == 0) return shares;
        return (shares * _total + supply - 1) / supply;
    }
    function previewWithdraw(uint256 assets) public view returns (uint256) {
        uint256 supply = ltLTCToken.totalSupply();
        uint256 _total = totalAssets();
        if (_total == 0) return 0;
        return (assets * supply + _total - 1) / _total;
    }
    function previewRedeem(uint256 shares) public view returns (uint256) { return convertToAssets(shares); }

    function deposit(uint256 assets, address receiver) public nonReentrant returns (uint256 shares) {
        if (assets == 0) revert ZeroAmount();
        if (address(ltLTCToken.lendingPool()) != address(this)) revert LtLTCNotSet();
        uint256 max = maxDeposit(receiver);
        if (assets > max) revert ExceedsMaxDeposit(receiver, assets, max);
        _accrueInterest();
        uint256 supply = ltLTCToken.totalSupply();
        if (supply == 0) {
            shares = assets;
            totalAssetShares += assets;
        } else {
            shares = (assets * supply) / totalAssets();
            totalAssetShares += assets;
        }
        ltLTCToken.mint(receiver, shares);
        asset.safeTransferFrom(msg.sender, address(this), assets);
        emit Deposit(msg.sender, receiver, assets, shares);
        return shares;
    }

    function mint(uint256 shares, address receiver) public nonReentrant returns (uint256 assets) {
        if (shares == 0) revert ZeroAmount();
        if (address(ltLTCToken.lendingPool()) != address(this)) revert LtLTCNotSet();
        uint256 max = maxMint(receiver);
        if (shares > max) revert ExceedsMaxMint(receiver, shares, max);
        _accrueInterest();
        uint256 supply = ltLTCToken.totalSupply();
        if (supply == 0) {
            assets = shares;
            totalAssetShares += shares;
        } else {
            assets = (shares * totalAssets() + supply - 1) / supply;
            totalAssetShares += assets;
        }
        ltLTCToken.mint(receiver, shares);
        asset.safeTransferFrom(msg.sender, address(this), assets);
        emit Deposit(msg.sender, receiver, assets, shares);
        return assets;
    }

    function withdraw(uint256 assets, address receiver, address owner) public nonReentrant returns (uint256 shares) {
        if (assets == 0) revert ZeroAmount();
        uint256 max = maxWithdraw(owner);
        if (assets > max) revert ExceedsMaxWithdraw(owner, assets, max);
        _accrueInterest();
        shares = (assets * ltLTCToken.totalSupply() + totalAssets() - 1) / totalAssets();
        totalAssetShares -= assets;
        if (msg.sender != owner) {
            ltLTCToken.burnFrom(owner, shares, msg.sender);
        } else {
            ltLTCToken.burn(owner, shares);
        }
        asset.safeTransfer(receiver, assets);
        emit Withdraw(msg.sender, receiver, owner, assets, shares);
        return shares;
    }

    function redeem(uint256 shares, address receiver, address owner) public nonReentrant returns (uint256 assets) {
        if (shares == 0) revert ZeroAmount();
        uint256 max = maxRedeem(owner);
        if (shares > max) revert ExceedsMaxRedeem(owner, shares, max);
        _accrueInterest();
        assets = (shares * totalAssetShares) / ltLTCToken.totalSupply();
        totalAssetShares -= assets;
        if (msg.sender != owner) {
            ltLTCToken.burnFrom(owner, shares, msg.sender);
        } else {
            ltLTCToken.burn(owner, shares);
        }
        asset.safeTransfer(receiver, assets);
        emit Withdraw(msg.sender, receiver, owner, assets, shares);
        return assets;
    }

    /// @notice Backward-compatible overload: deposit(amount) mints shares to msg.sender.
    function deposit(uint256 amount) external returns (uint256) {
        return deposit(amount, msg.sender);
    }

    /// @notice Backward-compatible: withdraw(shares) redeems shares from msg.sender and sends assets to msg.sender.
    function withdraw(uint256 shares) external returns (uint256) {
        return redeem(shares, msg.sender, msg.sender);
    }

    /// @notice Borrow asset from the pool (testnet: anyone can call for testing). Transfers wLTC to msg.sender.
    function increaseBorrowed(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        uint256 available = asset.balanceOf(address(this));
        if (amount > available) revert InsufficientLiquidity();
        totalBorrowed += amount;
        asset.safeTransfer(msg.sender, amount);
    }

    /// @notice Decrease total borrowed (testnet: anyone can call for testing)
    function decreaseBorrowed(uint256 amount) external {
        if (amount > totalBorrowed) revert InsufficientBorrowed();
        totalBorrowed -= amount;
    }
}
