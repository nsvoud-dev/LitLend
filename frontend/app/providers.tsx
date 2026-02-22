"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { WagmiProvider, createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";

const chainId = parseInt(process.env.NEXT_PUBLIC_CHAIN_ID || "31337", 10);
const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545";
const isLocalhost = chainId === 31337;

// No blockExplorers — avoids Etherscan links when testing on localhost; set NEXT_PUBLIC_BLOCK_EXPLORER_URL for testnet later
const chain = {
  id: chainId,
  name: isLocalhost ? "Localhost" : "LitVM Testnet",
  nativeCurrency: { name: isLocalhost ? "ETH" : "zkLTC", symbol: isLocalhost ? "ETH" : "zkLTC", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
} as const;

const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: { [chainId]: http(rpcUrl) },
});

const queryClient = new QueryClient();

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster position="top-center" toastOptions={{ duration: 4000, className: "!rounded-xl !border !border-white/10 !bg-navy-light/95 !backdrop-blur-xl !text-white !shadow-glow" }} />
      </QueryClientProvider>
    </WagmiProvider>
  );
}
