require("@nomicfoundation/hardhat-toolbox");

/**
 * LitLend — Hardhat config for LitVM (EVM-compatible ZK-rollup on Litecoin).
 * LitVM Testnet RPC and Chain ID: check https://docs.litvm.com/ for latest values (TBA at launch).
 */
const LITVM_TESTNET_RPC = process.env.LITVM_RPC_URL || "https://testnet.rpc.litvm.com";
const LITVM_CHAIN_ID = parseInt(process.env.LITVM_CHAIN_ID || "0x1337", 10); // Replace with official Chain ID when published

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.20",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
      viaIR: false,
    },
  },
  networks: {
    hardhat: {
      chainId: 31337,
    },
    localhost: {
      url: "http://127.0.0.1:8545",
    },
    litvm_testnet: {
      url: LITVM_TESTNET_RPC,
      chainId: LITVM_CHAIN_ID,
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
    },
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
};
