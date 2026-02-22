const hre = require("hardhat");

/**
 * LitLend deployment: ltLTC token -> LendingPool -> link token to pool.
 * Set PRIVATE_KEY and (optional) WLTC_ADDRESS for testnet. If WLTC_ADDRESS is not set, deploys MockWrappedLTC.
 */
async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log("Account balance:", (await hre.ethers.provider.getBalance(deployer.address)).toString());

  let assetAddress = process.env.WLTC_ADDRESS;

  if (!assetAddress) {
    console.log("WLTC_ADDRESS not set; deploying MockWrappedLTC...");
    const MockWrappedLTC = await hre.ethers.getContractFactory("MockWrappedLTC");
    const wltc = await MockWrappedLTC.deploy();
    await wltc.waitForDeployment();
    assetAddress = await wltc.getAddress();
    console.log("MockWrappedLTC deployed to:", assetAddress);
  } else {
    console.log("Using existing wLTC at:", assetAddress);
  }

  console.log("Deploying ltLTC...");
  const LtLTC = await hre.ethers.getContractFactory("ltLTC");
  const ltLTC = await LtLTC.deploy(deployer.address);
  await ltLTC.waitForDeployment();
  const ltLTCAddress = await ltLTC.getAddress();
  console.log("ltLTC deployed to:", ltLTCAddress);

  console.log("Deploying LendingPool...");
  const LendingPool = await hre.ethers.getContractFactory("LendingPool");
  const pool = await LendingPool.deploy(assetAddress, ltLTCAddress, deployer.address);
  await pool.waitForDeployment();
  const poolAddress = await pool.getAddress();
  console.log("LendingPool deployed to:", poolAddress);

  console.log("Linking ltLTC to LendingPool...");
  const tx = await ltLTC.setLendingPool(poolAddress);
  await tx.wait();
  console.log("ltLTC.setLendingPool done.");

  console.log("\n--- Summary ---");
  console.log("Asset (wLTC):", assetAddress);
  console.log("ltLTC:", ltLTCAddress);
  console.log("LendingPool:", poolAddress);
  console.log("\nFor frontend .env:");
  console.log(`NEXT_PUBLIC_LENDING_POOL_ADDRESS=${poolAddress}`);
  console.log(`NEXT_PUBLIC_LTLTC_ADDRESS=${ltLTCAddress}`);
  console.log(`NEXT_PUBLIC_WLTC_ADDRESS=${assetAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
