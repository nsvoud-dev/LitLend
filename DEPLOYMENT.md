# LitLend — Deploy to LitVM Testnet

Step-by-step guide to deploy LitLend contracts to the LitVM testnet (EVM-compatible ZK-rollup on Litecoin).

## Prerequisites

- Node.js 18+
- A wallet with testnet zkLTC (for gas). Get from the [LitVM Testnet Faucet](https://docs.litvm.com/get-started-on-testnet/add-to-wallet) when available.
- LitVM Testnet added to MetaMask (see [Add to Wallet](https://docs.litvm.com/get-started-on-testnet/add-to-wallet)).

## 1. Install dependencies

```bash
cd d:\softs\me\LitLend
npm install
```

## 2. Configure environment

Create a `.env` file in the project root (do not commit it):

```env
# Required for deployment
PRIVATE_KEY=your_hex_private_key_without_0x_prefix

# LitVM Testnet (replace with official values when published — see https://docs.litvm.com/)
LITVM_RPC_URL=https://testnet.rpc.litvm.com
LITVM_CHAIN_ID=0x1337

# Optional: if you already have wLTC on testnet, set its address to skip deploying MockWrappedLTC
# WLTC_ADDRESS=0x...
```

**Note:** At launch, LitVM will publish the official Testnet RPC URL and Chain ID. Until then, use the values from [LitVM docs](https://docs.litvm.com/) or [ChainList](https://chainlist.org/) (search for "LitVM").

## 3. Compile contracts

```bash
npx hardhat compile
```

## 4. Run tests (optional)

```bash
npx hardhat test
```

## 5. Deploy to LitVM Testnet

```bash
npx hardhat run scripts/deploy.js --network litvm_testnet
```

Or using env vars explicitly (PowerShell):

```powershell
$env:PRIVATE_KEY="your_private_key"
$env:LITVM_RPC_URL="https://testnet.rpc.litvm.com"
$env:LITVM_CHAIN_ID="12345"
npx hardhat run scripts/deploy.js --network litvm_testnet
```

The script will:

1. Deploy **MockWrappedLTC** (if `WLTC_ADDRESS` is not set) or use the existing wLTC address.
2. Deploy **ltLTC** (receipt token).
3. Deploy **LendingPool** (asset = wLTC, ltLTC, owner = deployer).
4. Call **ltLTC.setLendingPool(pool)** to link the token to the pool.

At the end you will see the deployed addresses. Copy them for the frontend:

- `NEXT_PUBLIC_LENDING_POOL_ADDRESS`
- `NEXT_PUBLIC_LTLTC_ADDRESS`
- `NEXT_PUBLIC_WLTC_ADDRESS`

## 6. Verify on block explorer (when available)

When LitVM Block Explorer is live, verify the contracts:

```bash
npx hardhat verify --network litvm_testnet <LENDING_POOL_ADDRESS> <WLTC_ADDRESS> <LTLTC_ADDRESS> <OWNER_ADDRESS>
```

(Adjust constructor args to match: asset, ltLTC, owner.)

## Troubleshooting

| Issue | Action |
|-------|--------|
| **Insufficient funds** | Get testnet zkLTC from the LitVM faucet. |
| **Nonce too low** | Wait for pending tx or reset nonce in your wallet. |
| **RPC error** | Confirm `LITVM_RPC_URL` and `LITVM_CHAIN_ID` from [docs.litvm.com](https://docs.litvm.com/). |
| **LtLTCNotSet** | Ensure deploy script ran fully and `setLendingPool` was called. |

## Local testing (Hardhat node)

```bash
npx hardhat node
```

In a second terminal:

```bash
npx hardhat run scripts/deploy.js --network localhost
```

Use the printed addresses in the frontend and connect MetaMask to Localhost 8545.

---

## Frontend (Next.js)

1. From project root, deploy locally or to testnet and copy the printed addresses.
2. Create `frontend/.env.local` (see `frontend/.env.example`):

   ```env
   NEXT_PUBLIC_LENDING_POOL_ADDRESS=0x...
   NEXT_PUBLIC_LTLTC_ADDRESS=0x...
   NEXT_PUBLIC_WLTC_ADDRESS=0x...
   NEXT_PUBLIC_CHAIN_ID=31337
   NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545
   ```

3. For LitVM Testnet, set `NEXT_PUBLIC_CHAIN_ID` and `NEXT_PUBLIC_RPC_URL` to the official testnet values.
4. Run the app:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

5. Open http://localhost:3000, connect MetaMask (same network as deployment), then use Deposit / Withdraw and view your ltLTC balance.
