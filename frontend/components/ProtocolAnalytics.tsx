"use client";

import { useReadContract } from "wagmi";
import { formatUnits } from "viem";
import { useEffect } from "react";
import { motion } from "framer-motion";
import { LENDING_POOL_ABI } from "@/lib/contracts";
import { LTC_USD_PRICE } from "@/lib/oracle";
import Tooltip from "@/components/Tooltip";

const LENDING_POOL = (process.env.NEXT_PUBLIC_LENDING_POOL_ADDRESS || "") as `0x${string}`;
const cardGlass = "rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl";
const REFETCH_INTERVAL_MS = 3000;

export default function ProtocolAnalytics({
  chainId,
  refreshTrigger = 0,
  showSpinner = false,
}: {
  chainId: number | undefined;
  refreshTrigger?: number;
  /** When true, show spinner and dim numbers (manual refresh or tx in progress). Background polling never shows spinner. */
  showSpinner?: boolean;
}) {
  const { data: totalAssets, refetch: refetchTotalAssets } = useReadContract({
    address: LENDING_POOL || undefined,
    abi: LENDING_POOL_ABI,
    functionName: "totalAssets",
    chainId: chainId ?? undefined,
    query: { enabled: !!LENDING_POOL, refetchInterval: REFETCH_INTERVAL_MS },
  });
  const { data: totalBorrowed, refetch: refetchTotalBorrowed } = useReadContract({
    address: LENDING_POOL || undefined,
    abi: LENDING_POOL_ABI,
    functionName: "totalBorrowed",
    chainId: chainId ?? undefined,
    query: { enabled: !!LENDING_POOL, refetchInterval: REFETCH_INTERVAL_MS },
  });
  const { data: currentRateBps, refetch: refetchRate } = useReadContract({
    address: LENDING_POOL || undefined,
    abi: LENDING_POOL_ABI,
    functionName: "currentRateBps",
    chainId: chainId ?? undefined,
    query: { enabled: !!LENDING_POOL, refetchInterval: REFETCH_INTERVAL_MS },
  });

  useEffect(() => {
    if (refreshTrigger > 0) {
      refetchTotalAssets();
      refetchTotalBorrowed();
      refetchRate();
    }
  }, [refreshTrigger, refetchTotalAssets, refetchTotalBorrowed, refetchRate]);

  const isRefreshing = showSpinner;

  const totalAssetsNum = totalAssets !== undefined ? Number(formatUnits(totalAssets, 18)) : 0;
  const totalBorrowedNum = totalBorrowed !== undefined ? Number(formatUnits(totalBorrowed, 18)) : 0;
  const rateBps = currentRateBps !== undefined ? Number(currentRateBps) : 0;

  const tvlUsd = totalAssetsNum * LTC_USD_PRICE;
  const availableLiquidity = Math.max(0, totalAssetsNum - totalBorrowedNum);
  const rateDecimal = rateBps / 10000;
  const protocolRevenue24h =
    totalBorrowedNum > 0 ? (totalBorrowedNum * LTC_USD_PRICE * rateDecimal) / 365 : 0;

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="mb-8"
    >
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
        Protocol Analytics
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center" aria-hidden>
          {isRefreshing && (
            <span
              className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#00f2ff] border-t-transparent"
              aria-label="Refreshing"
            />
          )}
        </span>
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <motion.div
          whileHover={{ scale: 1.02 }}
          className={`${cardGlass} p-5 shadow-glow`}
        >
          <Tooltip content="Total Value Locked: total assets in the pool valued in USD using the LTC/USD oracle price.">
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-silver">
              Total Value Locked
              <svg className="h-3.5 w-3.5 text-silver/70" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
              </svg>
            </span>
          </Tooltip>
          <p className="mt-2 flex min-h-9 items-center gap-2 text-2xl font-semibold tabular-nums text-[#00f2ff]">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center">
              {isRefreshing && (
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[#00f2ff] border-t-transparent" aria-hidden />
              )}
            </span>
            <motion.span animate={{ opacity: isRefreshing ? 0.7 : 1 }} transition={{ duration: 0.2 }} className="tabular-nums">
              ${tvlUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </motion.span>
          </p>
        </motion.div>
        <motion.div
          whileHover={{ scale: 1.02 }}
          className={`${cardGlass} p-5 shadow-glow`}
        >
          <span className="text-sm font-medium text-silver">Available Liquidity</span>
          <p className="mt-2 flex min-h-9 items-center gap-2 text-2xl font-semibold tabular-nums text-[#00f2ff]">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center">
              {isRefreshing && (
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[#00f2ff] border-t-transparent" aria-hidden />
              )}
            </span>
            <motion.span animate={{ opacity: isRefreshing ? 0.7 : 1 }} transition={{ duration: 0.2 }} className="tabular-nums">
              {availableLiquidity.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} LTC
            </motion.span>
          </p>
          <p className="mt-1 text-xs text-silver/80">Remaining LTC available for borrowing</p>
        </motion.div>
        <motion.div
          whileHover={{ scale: 1.02 }}
          className={`${cardGlass} p-5 shadow-glow`}
        >
          <span className="text-sm font-medium text-silver">Protocol Revenue (24h)</span>
          <p className="mt-2 flex min-h-9 items-center gap-2 text-2xl font-semibold tabular-nums text-[#00f2ff]">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center">
              {isRefreshing && (
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[#00f2ff] border-t-transparent" aria-hidden />
              )}
            </span>
            <motion.span animate={{ opacity: isRefreshing ? 0.7 : 1 }} transition={{ duration: 0.2 }} className="tabular-nums">
              ${protocolRevenue24h.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </motion.span>
          </p>
          <p className="mt-1 text-xs text-silver/80">Simulated from borrow interest</p>
        </motion.div>
      </div>
    </motion.section>
  );
}
