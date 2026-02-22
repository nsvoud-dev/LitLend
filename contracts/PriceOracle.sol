// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title PriceOracle (Mock)
 * @author LitLend
 * @notice Returns mock LTC/USD price for frontend and contract use. Replace with real oracle (e.g. Chainlink) in production.
 */
contract PriceOracle {
    /// @notice LTC/USD price with 8 decimals (e.g. 85e8 = $85.00)
    uint256 public constant LTC_USD = 85e8;

    /// @notice Get LTC price in USD (8 decimals)
    function getLtcUsdPrice() external pure returns (uint256) {
        return LTC_USD;
    }
}
