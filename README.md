# LitLend

**The Algorithmic Liquidity & Yield Engine for LitVM.**

---

LitLend is a non-custodial lending protocol built to empower the **Litecoin L2 ecosystem** with efficient, transparent lending markets. It combines ERC-4626 vault standards, dynamic interest rates, and real-time analytics to deliver a professional DeFi experience on [LitVM](https://litvm.org) — an EVM-compatible ZK-rollup on Litecoin.

---

## 📋 Core Features

| Area | Description |
|------|-------------|
| **ERC-4626 Standardized Vaults** | High interoperability for yield-bearing assets; ltLTC (receipt token) is fully composable with other protocols. |
| **Supply & Yield** | Users lend wLTC to the pool and earn **dynamic interest**; APY updates automatically with utilization. |
| **Non-Custodial Borrowing** | Over-collateralized borrowing with real-time **Health Factor** and utilization display; borrows are testnet-open for validation. |
| **Dynamic Interest Rate Model** | APY adjusts automatically based on pool utilization (supply/demand); borrow APY = supply APY × 1.2 (spread). |
| **Ecosystem Ready** | Integrated **Bridge UI** placeholder and “Under Development” status for the LitVM Canonical Bridge; ready for mainnet bridge integration. |

---

## 🛠 Technical Excellence

### Real-Time Analytics & UX & UX

- **Protocol Analytics**: TVL, Available Liquidity, and 24h Protocol Revenue with silent background polling (no UI flicker).
- **Stable Layout**: Tabular numerals, fixed-width spinner slots, and capped utilization (e.g. 100% max, “Pool Depleted” warning when borrowed ≥ assets).
- **Instant Feedback**: Success toasts on Mint, Deposit, Withdraw, and Borrow; refetch on tx success plus delayed refetch (1.5s) for reliable state.

### Security & Risk

- **Utilization-based risk**: Rates and caps respect pool capacity; over-collateralization and liquidity checks in `increaseBorrowed` (transfer only when balance allows).
- **ReentrancyGuard** and **SafeERC20** on the LendingPool; borrow flow transfers wLTC only after state update.

### Tech Stack

| Layer | Technology |
|-------|------------|
| **Smart Contracts** | Solidity 0.8.20, OpenZeppelin (ERC-20, Ownable, ReentrancyGuard, SafeERC20) |
| **Dev Environment** | Hardhat (compile, test, deploy); optimizer 200 runs |
| **Frontend** | Next.js 14+ (App Router), React 18 |
| **Styling** | Tailwind CSS (glassmorphism, electric blue theme) |
| **Motion** | Framer Motion (tabs, modals, transitions) |
| **Blockchain** | Wagmi + Viem (reads, writes, tx receipts) |
| **Feedback** | react-hot-toast |

> **Design choice:** The LendingPool uses **totalAssetShares** plus accrued interest to derive `totalAssets()`, and a utilization-based curve (base rate + slope) for `currentRateBps()`. Borrows increase `totalBorrowed` and transfer wLTC to the user; the UI caps utilization at 100% and shows “Pool Depleted” when borrowed ≥ assets.

---

## 🚀 Local Development & Testing

### Quick Start

1. **Install dependencies (monorepo root and frontend):**

   ```bash
   npm install
   cd frontend && npm install && cd ..
   ```

2. **Start a local Hardhat node** (leave it running in one terminal):

   ```bash
   npx hardhat node
   ```

3. **Deploy contracts** (in a second terminal):

   ```bash
   npx hardhat run scripts/deploy.js --network localhost
   ```

4. **Configure the frontend** — copy the printed addresses into `frontend/.env.local`:

   ```env
   NEXT_PUBLIC_LENDING_POOL_ADDRESS=<LendingPool address>
   NEXT_PUBLIC_LTLTC_ADDRESS=<ltLTC address>
   NEXT_PUBLIC_WLTC_ADDRESS=<MockWrappedLTC address>
   NEXT_PUBLIC_CHAIN_ID=31337
   NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545
   ```

5. **Run the app:**

   ```bash
   cd frontend && npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000), connect MetaMask (or Rabby) to **Localhost 31337**, and use the UI to mint test wLTC, deposit, and borrow.

### Developer Tools (Hardhat Console)

Attach to the running node:

```bash
npx hardhat console --network localhost
```

**Fund a wallet with native token (for gas):**

```javascript
const [deployer] = await ethers.getSigners();
await deployer.sendTransaction({
  to: "0xRECIPIENT_ADDRESS",
  value: ethers.parseEther("1"),
});
```

**Mint test wLTC to a user:**

```javascript
const wltc = await ethers.getContractAt("MockWrappedLTC", "YOUR_WLTC_CONTRACT_ADDRESS");
await wltc.mint("0xUSER_ADDRESS", ethers.parseEther("10"));
```

Replace `0xRECIPIENT_ADDRESS`, `0xUSER_ADDRESS`, and `YOUR_WLTC_CONTRACT_ADDRESS` with the values from your deploy output or `.env.local`.

### Wallet / Node Tips

- **After restarting the local node:** Reset account state in MetaMask/Rabby (e.g. **Settings → Advanced → Clear activity tab data** or **Reset account**) so nonce and cache match the new chain.
- **Wrong nonce errors:** Usually fixed by the reset above or by switching to an account that has not been used on the current chain.

---

## 📁 Repository Structure

```
LitLend/
├── contracts/
│   ├── LendingPool.sol      # ERC-4626 vault, dynamic rate, borrow (transfer wLTC)
│   ├── ltLTC.sol            # ERC-20 receipt token (mint/burn by pool)
│   ├── PriceOracle.sol      # Mock LTC/USD oracle
│   └── mock/
│       └── MockWrappedLTC.sol
├── scripts/
│   └── deploy.js            # Deploy wLTC → ltLTC → LendingPool → link
├── frontend/                 # Next.js 14, Tailwind, Wagmi, Framer Motion
├── hardhat.config.js
└── README.md
```

---

## 🗺 Roadmap

| Phase | Focus | Status |
|-------|--------|--------|
| **Phase 1** | Functional MVP on local testnet: core lending/borrowing, dynamic APY, Protocol Analytics, Bridge UI placeholder. | **Current** |
| **Phase 2** | Public testnet deployment; integration with real LitVM oracles and canonical bridge. | Planned |
| **Phase 3** | Smart contract audit; liquidation engine and per-user health factor. | Planned |
| **Phase 4** | Mainnet launch; multi-asset support (LTC, wrapped assets); governance token. | Future |

---

## License

MIT.
