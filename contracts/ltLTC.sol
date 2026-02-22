// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title ltLTC
 * @author LitLend
 * @notice ERC-4626 share token for the LitLend vault. Represents ownership in the LendingPool.
 * @dev Mint and burn restricted to LendingPool. burnFrom(owner, amount, spender) for ERC-4626 withdraw/redeem by third party.
 */
contract ltLTC is ERC20, Ownable {
    address public lendingPool;

    error OnlyLendingPool();
    error LendingPoolAlreadySet();

    constructor(address _owner) ERC20("LitLend LTC", "ltLTC") Ownable(_owner) {}

    function setLendingPool(address _lendingPool) external onlyOwner {
        if (lendingPool != address(0)) revert LendingPoolAlreadySet();
        lendingPool = _lendingPool;
    }

    function mint(address to, uint256 amount) external {
        if (msg.sender != lendingPool || lendingPool == address(0)) revert OnlyLendingPool();
        _mint(to, amount);
    }

    function burn(address from, uint256 amount) external {
        if (msg.sender != lendingPool || lendingPool == address(0)) revert OnlyLendingPool();
        _burn(from, amount);
    }

    /// @notice ERC-4626: burn from owner after spending spender's allowance (for withdraw/redeem by third party).
    function burnFrom(address from, uint256 amount, address spender) external {
        if (msg.sender != lendingPool || lendingPool == address(0)) revert OnlyLendingPool();
        _spendAllowance(from, spender, amount);
        _burn(from, amount);
    }
}
