// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title MockWrappedLTC
 * @notice Mock wLTC for local and testnet deployment. Replace with real wLTC address on mainnet.
 */
contract MockWrappedLTC is ERC20 {
    constructor() ERC20("Wrapped Litecoin", "wLTC") {
        _mint(msg.sender, 1_000_000 * 10**18);
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
