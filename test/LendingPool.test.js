const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("LitLend", function () {
  let wltc, ltLTC, pool;
  let owner, user1;

  before(async function () {
    [owner, user1] = await ethers.getSigners();
    const MockWrappedLTC = await ethers.getContractFactory("MockWrappedLTC");
    wltc = await MockWrappedLTC.deploy();
    await wltc.waitForDeployment();

    const LtLTC = await ethers.getContractFactory("ltLTC");
    ltLTC = await LtLTC.deploy(owner.address);
    await ltLTC.waitForDeployment();

    const LendingPool = await ethers.getContractFactory("LendingPool");
    pool = await LendingPool.deploy(await wltc.getAddress(), await ltLTC.getAddress(), owner.address);
    await pool.waitForDeployment();

    await ltLTC.setLendingPool(await pool.getAddress());
    // MockWrappedLTC mints to deployer; send wLTC to user1 for tests
    await wltc.connect(owner).transfer(user1.address, ethers.parseEther("1000"));
  });

  it("First deposit mints 1:1 shares", async function () {
    const amount = ethers.parseEther("100");
    await wltc.connect(user1).approve(await pool.getAddress(), amount);
    await pool.connect(user1).deposit(amount);
    expect(await ltLTC.balanceOf(user1.address)).to.equal(amount);
    expect(await wltc.balanceOf(await pool.getAddress())).to.equal(amount);
  });

  it("Preview deposit/withdraw", async function () {
    const depositAmount = ethers.parseEther("50");
    const shares = await pool.previewDeposit(depositAmount);
    expect(shares).to.be.gt(0);
    const withdrawAmount = await pool.previewWithdraw(shares);
    expect(withdrawAmount).to.equal(depositAmount);
  });

  it("Withdraw returns asset", async function () {
    const shares = ethers.parseEther("25");
    const before = await wltc.balanceOf(user1.address);
    await pool.connect(user1).withdraw(shares);
    const after = await wltc.balanceOf(user1.address);
    expect(after - before).to.equal(await pool.previewWithdraw(shares));
  });
});
