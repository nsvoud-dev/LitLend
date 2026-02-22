"use client";

import {
  useAccount,
  useConnect,
  useDisconnect,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
  useWatchContractEvent,
  usePublicClient,
} from "wagmi";
import { parseUnits, formatUnits } from "viem";
import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LENDING_POOL_ABI, ERC20_ABI, MOCK_WLTC_ABI } from "@/lib/contracts";
import { LTC_USD_PRICE } from "@/lib/oracle";
import toast from "react-hot-toast";
import Tooltip from "@/components/Tooltip";
import ProtocolAnalytics from "@/components/ProtocolAnalytics";

const LITVM_UPDATES_URL = "https://litvm.org";

const LENDING_POOL = (process.env.NEXT_PUBLIC_LENDING_POOL_ADDRESS || "") as `0x${string}`;
const LTLTC = (process.env.NEXT_PUBLIC_LTLTC_ADDRESS || "") as `0x${string}`;
const WLTC = (process.env.NEXT_PUBLIC_WLTC_ADDRESS || "") as `0x${string}`;

const REFETCH_INTERVAL_MS = 3000;

type ActionType = "Deposit" | "Withdraw";
type ActivityStatus = "Success" | "Pending";

export interface ActivityItem {
  id: string;
  type: ActionType;
  amount: string;
  status: ActivityStatus;
  timeLabel: string;
  txHash: `0x${string}`;
  blockNumber?: bigint;
}

function getTxExplorerUrl(txHash: `0x${string}` | undefined, chainId: number | undefined): string | null {
  if (!txHash) return null;
  if (chainId === 31337) return null;
  const url = process.env.NEXT_PUBLIC_BLOCK_EXPLORER_URL;
  if (!url) return null;
  return `${url.replace(/\/$/, "")}/tx/${txHash}`;
}

function timeAgo(seconds: number): string {
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} mins ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hrs ago`;
  return `${Math.floor(seconds / 86400)} days ago`;
}

const cardGlass = "rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl";
const inputGlass = "rounded-xl border border-white/10 bg-white/5 backdrop-blur-sm text-silver placeholder-silver/60 focus:border-electric/50 focus:outline-none focus:ring-1 focus:ring-electric/30";

type TabId = "supply" | "borrow";

function DepositWithdraw() {
  const [tab, setTab] = useState<TabId>("supply");
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [borrowAmount, setBorrowAmount] = useState("");
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [isManualRefreshFeedback, setIsManualRefreshFeedback] = useState(false);
  const manualRefreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { address, chainId } = useAccount();
  const publicClient = usePublicClient();

  const { data: wltcBalance, refetch: refetchWltcBalance } = useReadContract({
    address: WLTC,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    chainId: chainId ?? undefined,
    query: { enabled: !!address, refetchInterval: REFETCH_INTERVAL_MS },
  });
  const { data: ltltcBalance, refetch: refetchLtltcBalance } = useReadContract({
    address: LTLTC,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    chainId: chainId ?? undefined,
    query: { enabled: !!address, refetchInterval: REFETCH_INTERVAL_MS },
  });
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: WLTC,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: address && LENDING_POOL ? [address, LENDING_POOL] : undefined,
    chainId: chainId ?? undefined,
    query: { enabled: !!address && !!LENDING_POOL, refetchInterval: REFETCH_INTERVAL_MS },
  });
  const { data: currentRateBps, refetch: refetchCurrentRateBps } = useReadContract({
    address: LENDING_POOL || undefined,
    abi: LENDING_POOL_ABI,
    functionName: "currentRateBps",
    chainId: chainId ?? undefined,
    query: { enabled: !!LENDING_POOL, refetchInterval: REFETCH_INTERVAL_MS },
  });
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
  const { data: ltLtcTotalSupply, refetch: refetchLtLtcTotalSupply } = useReadContract({
    address: LTLTC || undefined,
    abi: ERC20_ABI,
    functionName: "totalSupply",
    args: undefined,
    chainId: chainId ?? undefined,
    query: { enabled: !!LTLTC, refetchInterval: REFETCH_INTERVAL_MS },
  });

  const utilizationPctRaw =
    totalAssets !== undefined &&
    totalBorrowed !== undefined &&
    Number(totalAssets) > 0
      ? (Number(totalBorrowed) / Number(totalAssets)) * 100
      : 0;
  const utilizationPct = Math.min(100, utilizationPctRaw);
  const poolDepleted =
    totalAssets !== undefined &&
    totalBorrowed !== undefined &&
    Number(totalAssets) > 0 &&
    Number(totalBorrowed) >= Number(totalAssets);

  const { writeContract: approveWltc, data: approveHash } = useWriteContract();
  const { writeContract: deposit, data: depositHash } = useWriteContract();
  const { writeContract: withdraw, data: withdrawHash } = useWriteContract();
  const { writeContract: increaseBorrowed, data: borrowHash, isPending: isBorrowPending } = useWriteContract();
  const {
    writeContract: mintWltc,
    data: mintHash,
    isPending: isMintWritePending,
    error: mintWriteError,
    reset: resetMintWrite,
  } = useWriteContract();

  const { data: mintReceipt, isLoading: isMintPending, isSuccess: isMintReceiptSuccess } = useWaitForTransactionReceipt({
    hash: mintHash,
    confirmations: 1,
    query: { enabled: !!mintHash },
  });
  const isMintInProgress = isMintWritePending || (!!mintHash && isMintPending);

  const { isLoading: isApprovePending, data: approveReceipt, isSuccess: isApproveSuccess } = useWaitForTransactionReceipt({
    hash: approveHash,
    confirmations: 1,
    query: { enabled: !!approveHash },
  });
  const { isLoading: isDepositPending, data: depositReceipt, isSuccess: isDepositSuccess } = useWaitForTransactionReceipt({
    hash: depositHash,
    confirmations: 1,
    query: { enabled: !!depositHash },
  });
  const { isLoading: isWithdrawPending, data: withdrawReceipt, isSuccess: isWithdrawSuccess } = useWaitForTransactionReceipt({
    hash: withdrawHash,
    confirmations: 1,
    query: { enabled: !!withdrawHash },
  });
  const { data: borrowReceipt, isSuccess: isBorrowSuccess } = useWaitForTransactionReceipt({
    hash: borrowHash,
    confirmations: 1,
    query: { enabled: !!borrowHash },
  });

  const isTxInProgress =
    isDepositPending ||
    isWithdrawPending ||
    isBorrowPending ||
    isMintInProgress;
  const isRefreshingData = isManualRefreshFeedback || isTxInProgress;

  useEffect(() => {
    if (isApproveSuccess && approveReceipt?.status === "success") refetchAllowance();
  }, [isApproveSuccess, approveReceipt?.status, refetchAllowance]);

  const refetchAllProtocolData = useCallback(() => {
    refetchWltcBalance();
    refetchLtltcBalance();
    refetchAllowance();
    refetchCurrentRateBps();
    refetchTotalAssets();
    refetchTotalBorrowed();
    refetchLtLtcTotalSupply();
  }, [
    refetchWltcBalance,
    refetchLtltcBalance,
    refetchAllowance,
    refetchCurrentRateBps,
    refetchTotalAssets,
    refetchTotalBorrowed,
    refetchLtLtcTotalSupply,
  ]);

  useEffect(() => {
    if (isMintReceiptSuccess && mintReceipt?.status === "success") {
      toast.success("Transaction successful! Pool data updated.");
      refetchAllProtocolData();
      setRefreshTrigger((t) => t + 1);
    }
  }, [isMintReceiptSuccess, mintReceipt?.status, refetchAllProtocolData]);
  useEffect(() => {
    if (isDepositSuccess && depositReceipt?.status === "success") {
      toast.success("Transaction successful! Pool data updated.");
      refetchAllProtocolData();
      setRefreshTrigger((t) => t + 1);
    }
  }, [isDepositSuccess, depositReceipt?.status, refetchAllProtocolData]);
  useEffect(() => {
    if (isWithdrawSuccess && withdrawReceipt?.status === "success") {
      toast.success("Transaction successful! Pool data updated.");
      refetchAllProtocolData();
      setRefreshTrigger((t) => t + 1);
    }
  }, [isWithdrawSuccess, withdrawReceipt?.status, refetchAllProtocolData]);
  useEffect(() => {
    if (isBorrowSuccess && borrowReceipt?.status === "success") {
      toast.success("Transaction successful! Pool data updated.");
      refetchAllProtocolData();
      setRefreshTrigger((t) => t + 1);
      const t = setTimeout(() => {
        refetchAllProtocolData();
        setRefreshTrigger((prev) => prev + 1);
      }, 1500);
      return () => clearTimeout(t);
    }
  }, [isBorrowSuccess, borrowReceipt?.status, borrowReceipt, refetchAllProtocolData]);

  useEffect(() => {
    return () => {
      if (manualRefreshTimeoutRef.current) clearTimeout(manualRefreshTimeoutRef.current);
    };
  }, []);

  const handleManualRefresh = useCallback(() => {
    refetchAllProtocolData();
    if (manualRefreshTimeoutRef.current) clearTimeout(manualRefreshTimeoutRef.current);
    setIsManualRefreshFeedback(true);
    manualRefreshTimeoutRef.current = setTimeout(() => {
      setIsManualRefreshFeedback(false);
      manualRefreshTimeoutRef.current = null;
    }, 1000);
  }, [refetchAllProtocolData]);

  const addActivity = useCallback((item: ActivityItem) => {
    setActivities((prev) => {
      const idx = prev.findIndex((p) => p.txHash === item.txHash && p.type === item.type);
      if (idx >= 0) return prev.map((p, i) => (i === idx ? { ...p, ...item } : p));
      return [item, ...prev].slice(0, 50);
    });
  }, []);

  const updateActivityByTx = useCallback((txHash: `0x${string}`, status: ActivityStatus) => {
    setActivities((prev) =>
      prev.map((a) => (a.txHash === txHash ? { ...a, status, timeLabel: "Just now" } : a))
    );
  }, []);

  useWatchContractEvent({
    address: LENDING_POOL || undefined,
    abi: LENDING_POOL_ABI,
    eventName: "Deposit",
    onLogs(logs) {
      for (const log of logs) {
        const args = (log as { args?: { sender?: string; assets?: bigint; shares?: bigint } }).args;
        if (!args?.assets || !log.transactionHash) continue;
        addActivity({
          id: `${log.transactionHash}-${log.logIndex}`,
          type: "Deposit",
          amount: formatUnits(args.assets, 18),
          status: "Success",
          timeLabel: "Just now",
          txHash: log.transactionHash,
          blockNumber: log.blockNumber,
        });
      }
    },
  });

  useWatchContractEvent({
    address: LENDING_POOL || undefined,
    abi: LENDING_POOL_ABI,
    eventName: "Withdraw",
    onLogs(logs) {
      for (const log of logs) {
        const args = (log as { args?: { receiver?: string; assets?: bigint; shares?: bigint } }).args;
        if (!args?.assets || !log.transactionHash) continue;
        addActivity({
          id: `${log.transactionHash}-${log.logIndex}`,
          type: "Withdraw",
          amount: formatUnits(args.assets, 18),
          status: "Success",
          timeLabel: "Just now",
          txHash: log.transactionHash,
          blockNumber: log.blockNumber,
        });
      }
    },
  });

  useEffect(() => {
    if (!LENDING_POOL || !publicClient || !chainId) return;
    let cancelled = false;
    (async () => {
      try {
        const [depositLogs, withdrawLogs] = await Promise.all([
          publicClient.getContractEvents({ address: LENDING_POOL, abi: LENDING_POOL_ABI, eventName: "Deposit" }),
          publicClient.getContractEvents({ address: LENDING_POOL, abi: LENDING_POOL_ABI, eventName: "Withdraw" }),
        ]);
        if (cancelled) return;
        const items: ActivityItem[] = [];
        const now = Math.floor(Date.now() / 1000);
        for (const log of depositLogs) {
          const args = (log as { args?: { assets?: bigint } }).args;
          if (!args?.assets || !log.transactionHash) continue;
          let timeLabel = "Confirmed";
          if (log.blockNumber) {
            try {
              const block = await publicClient.getBlock({ blockNumber: log.blockNumber });
              if (block?.timestamp) timeLabel = timeAgo(now - Number(block.timestamp));
            } catch {}
          }
          items.push({
            id: `past-${log.transactionHash}-${log.logIndex}`,
            type: "Deposit",
            amount: formatUnits(args.assets, 18),
            status: "Success",
            timeLabel,
            txHash: log.transactionHash,
            blockNumber: log.blockNumber,
          });
        }
        for (const log of withdrawLogs) {
          const args = (log as { args?: { assets?: bigint } }).args;
          if (!args?.assets || !log.transactionHash) continue;
          let timeLabel = "Confirmed";
          if (log.blockNumber) {
            try {
              const block = await publicClient.getBlock({ blockNumber: log.blockNumber });
              if (block?.timestamp) timeLabel = timeAgo(now - Number(block.timestamp));
            } catch {}
          }
          items.push({
            id: `past-${log.transactionHash}-${log.logIndex}`,
            type: "Withdraw",
            amount: formatUnits(args.assets, 18),
            status: "Success",
            timeLabel,
            txHash: log.transactionHash,
            blockNumber: log.blockNumber,
          });
        }
        items.sort((a, b) => Number((b.blockNumber ?? BigInt(0)) - (a.blockNumber ?? BigInt(0))));
        setActivities((prev) => {
          const byKey = new Map(prev.map((p) => [`${p.txHash}-${p.type}`, p]));
          for (const it of items) {
            const key = `${it.txHash}-${it.type}`;
            if (!byKey.has(key)) byKey.set(key, { ...it, id: `past-${it.txHash}-${it.blockNumber ?? 0}` });
          }
          return Array.from(byKey.values())
            .sort((a, b) => Number((b.blockNumber ?? BigInt(0)) - (a.blockNumber ?? BigInt(0))))
            .slice(0, 50);
        });
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [LENDING_POOL, publicClient, chainId]);

  useEffect(() => {
    if (depositHash && depositAmount) {
      addActivity({
        id: `pending-${depositHash}`,
        type: "Deposit",
        amount: depositAmount,
        status: "Pending",
        timeLabel: "Just now",
        txHash: depositHash,
      });
    }
  }, [depositHash]);
  useEffect(() => {
    if (depositReceipt?.status === "success" && depositHash) updateActivityByTx(depositHash, "Success");
  }, [depositReceipt?.status, depositHash, updateActivityByTx]);

  useEffect(() => {
    if (withdrawHash && withdrawAmount) {
      addActivity({
        id: `pending-${withdrawHash}`,
        type: "Withdraw",
        amount: withdrawAmount,
        status: "Pending",
        timeLabel: "Just now",
        txHash: withdrawHash,
      });
    }
  }, [withdrawHash]);
  useEffect(() => {
    if (withdrawReceipt?.status === "success" && withdrawHash) updateActivityByTx(withdrawHash, "Success");
  }, [withdrawReceipt?.status, withdrawHash, updateActivityByTx]);

  const depositWei = depositAmount ? parseUnits(depositAmount, 18) : BigInt(0);
  const needsApproval = LENDING_POOL && allowance !== undefined && depositWei > BigInt(0) && allowance < depositWei;

  const handleApprove = () => {
    if (!WLTC || !LENDING_POOL) return;
    approveWltc({ address: WLTC, abi: ERC20_ABI, functionName: "approve", args: [LENDING_POOL, depositWei] });
  };
  const handleDeposit = () => {
    if (!LENDING_POOL || !depositAmount) return;
    deposit({
      address: LENDING_POOL,
      abi: LENDING_POOL_ABI,
      functionName: "deposit",
      args: [parseUnits(depositAmount, 18)],
    });
  };
  const handleWithdraw = () => {
    if (!LENDING_POOL || !withdrawAmount) return;
    withdraw({
      address: LENDING_POOL,
      abi: LENDING_POOL_ABI,
      functionName: "withdraw",
      args: [parseUnits(withdrawAmount, 18)],
    });
  };
  const handleMintTestWltc = () => {
    if (!WLTC || !address) return;
    resetMintWrite?.();
    mintWltc({
      address: WLTC,
      abi: MOCK_WLTC_ABI,
      functionName: "mint",
      args: [address, parseUnits("10", 18)],
    });
  };
  const handleBorrow = () => {
    if (!LENDING_POOL || !borrowAmount) return;
    try {
      const amountWei = parseUnits(borrowAmount, 18);
      increaseBorrowed({
        address: LENDING_POOL,
        abi: LENDING_POOL_ABI,
        functionName: "increaseBorrowed",
        args: [amountWei],
      });
    } catch {
      // Invalid number input; ignore
    }
  };
  const mintError = mintWriteError;

  const supplyRatePct = currentRateBps !== undefined ? Number(currentRateBps) / 100 : 0;
  const borrowRatePct = supplyRatePct * 1.2;
  const userSupplyAssets =
    ltltcBalance !== undefined &&
    totalAssets !== undefined &&
    ltLtcTotalSupply !== undefined &&
    ltLtcTotalSupply > BigInt(0)
      ? Number((ltltcBalance * totalAssets) / ltLtcTotalSupply) / 1e18
      : 0;
  const borrowCapacity = userSupplyAssets * 0.8;

  if (!LENDING_POOL || !LTLTC || !WLTC) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className={`${cardGlass} p-6 text-center`}
      >
        <p className="text-silver">Set NEXT_PUBLIC_LENDING_POOL_ADDRESS, NEXT_PUBLIC_LTLTC_ADDRESS, and NEXT_PUBLIC_WLTC_ADDRESS in .env.local</p>
      </motion.div>
    );
  }

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className={`${cardGlass} overflow-hidden shadow-glow`}
      >
        <div className="flex border-b border-white/10">
          {(["supply", "borrow"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`relative flex-1 py-4 text-sm font-medium transition ${
                tab === t ? "text-[#00f2ff]" : "text-silver hover:text-white"
              }`}
            >
              {t === "supply" ? "Supply" : "Borrow"}
              {tab === t && (
                <motion.span
                  layoutId="tabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#00f2ff]"
                  transition={{ type: "spring", damping: 25, stiffness: 300 }}
                />
              )}
            </button>
          ))}
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {tab === "supply" && (
          <motion.div
            key="supply"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 8 }}
            transition={{ duration: 0.2 }}
            className="space-y-6"
          >
      <div className="grid gap-4 sm:grid-cols-2">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          whileHover={{ scale: 1.02 }}
          className={`${cardGlass} p-6 shadow-glow`}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-silver">wLTC Balance</span>
            <button
              type="button"
              onClick={handleManualRefresh}
              className="text-xs text-electric hover:underline"
            >
              Refresh
            </button>
          </div>
          <p className="flex min-h-9 items-center gap-2 text-2xl font-semibold tracking-tight tabular-nums text-white">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center">
              {isRefreshingData && (
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[#00f2ff] border-t-transparent" aria-hidden />
              )}
            </span>
            <motion.span animate={{ opacity: isRefreshingData ? 0.7 : 1 }} transition={{ duration: 0.2 }} className="tabular-nums">
              {wltcBalance !== undefined ? formatUnits(wltcBalance, 18) : "0.00"}
            </motion.span>
          </p>
          <p className="mt-1 min-h-6 text-sm text-silver/80 tabular-nums">
            <motion.span animate={{ opacity: isRefreshingData ? 0.7 : 1 }} transition={{ duration: 0.2 }} className="tabular-nums">
              {wltcBalance !== undefined
                ? `≈ $${(Number(formatUnits(wltcBalance, 18)) * LTC_USD_PRICE).toFixed(2)}`
                : "≈ $0.00"}
            </motion.span>
          </p>
          <div className="mt-4 border-t border-white/10 pt-3">
            <span className="text-sm text-silver">Wallet Info</span>
            <p className="mt-2 text-xs text-silver/80">
              Address: {address ? `${address.slice(0, 5)}...${address.slice(-4)}` : "—"}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-silver/80">
              Protocol Allowance:{" "}
              {allowance !== undefined ? (
                allowance > 0 ? (
                  <>
                    <span className="text-green-400">Approved: Yes</span>
                    <span className="inline-block h-3.5 w-3.5 rounded-full bg-green-400/20 flex items-center justify-center" aria-hidden>
                      <svg className="h-2.5 w-2.5 text-green-400" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    </span>
                  </>
                ) : (
                  <span>Approved: No</span>
                )
              ) : (
                "—"
              )}
            </p>
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05 }}
          whileHover={{ scale: 1.02 }}
          className={`${cardGlass} p-6 shadow-glow`}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-silver">ltLTC Balance</span>
          </div>
          <p className="flex min-h-9 items-center gap-2 text-2xl font-semibold tracking-tight tabular-nums text-[#00f2ff]">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center">
              {isRefreshingData && (
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[#00f2ff] border-t-transparent" aria-hidden />
              )}
            </span>
            <motion.span animate={{ opacity: isRefreshingData ? 0.7 : 1 }} transition={{ duration: 0.2 }} className="tabular-nums">
              {ltltcBalance !== undefined ? formatUnits(ltltcBalance, 18) : "0.00"}
            </motion.span>
          </p>
          <div className="mt-4 border-t border-white/10 pt-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-silver">Net APY (Supply)</span>
              <span
                className="inline-flex items-center gap-1.5 text-sm text-[#00f2ff]"
                title="Supply APY is dynamic and based on pool utilization"
              >
                <span
                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#00f2ff] animate-pulse"
                  aria-hidden
                />
                <span className="text-xs uppercase tracking-wide opacity-90">Live</span>
                <motion.span
                  className="font-semibold tabular-nums"
                  animate={{ opacity: isRefreshingData ? 0.7 : 1 }}
                  transition={{ duration: 0.2 }}
                >
                  {currentRateBps !== undefined
                    ? `${(Number(currentRateBps) / 100).toFixed(2)}%`
                    : "0.00%"}
                </motion.span>
              </span>
            </div>
            <p className="mt-1 text-xs text-silver/80">
              APY is dynamic and based on pool utilization
            </p>
            <div className="mt-3 min-h-6">
              {poolDepleted && (
                <p className="mb-1.5 text-xs font-medium text-amber-400">Warning: Pool Depleted</p>
              )}
              <div className="flex items-center justify-between text-xs text-silver">
                <Tooltip content={poolDepleted ? "Borrowed >= pool assets. No liquidity available until repayments or new deposits." : "Utilization = total borrowed / total assets. Higher utilization increases supply APY and borrow cost."}>
                  <motion.span
                    className="tabular-nums"
                    animate={{ opacity: isRefreshingData ? 0.7 : 1 }}
                    transition={{ duration: 0.2 }}
                  >
                    Utilization: {totalAssets !== undefined && totalBorrowed !== undefined ? `${utilizationPct.toFixed(1)}%` : "0.0%"}
                    {poolDepleted && " (capped)"}
                  </motion.span>
                </Tooltip>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${poolDepleted ? "bg-amber-500" : "bg-electric"}`}
                  style={{ width: `${utilizationPct}%` }}
                />
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        className={`${cardGlass} shadow-glow`}
      >
        <div className="border-b border-white/10 p-4">
          <h2 className="text-lg font-semibold text-white">Get test wLTC</h2>
          <p className="mt-1 text-sm text-silver">Mint 10 wLTC for testing on localhost.</p>
        </div>
        <div className="p-4">
          {mintError && (
            <p className="mb-3 text-sm text-red-400">{mintError.message || "Mint failed"}</p>
          )}
          {mintHash && (
            <p className="mb-2 text-xs text-silver">
              Tx: {mintHash.slice(0, 10)}…{mintHash.slice(-8)}
              {getTxExplorerUrl(mintHash, chainId) ? (
                <a href={getTxExplorerUrl(mintHash, chainId)!} target="_blank" rel="noopener noreferrer" className="ml-2 text-electric hover:underline">View on Explorer</a>
              ) : (
                chainId === 31337 && <span className="ml-2">(Localhost)</span>
              )}
            </p>
          )}
          <button
            type="button"
            onClick={handleMintTestWltc}
            disabled={isMintInProgress}
            className="w-full rounded-xl bg-white/10 py-3 font-medium text-white transition hover:bg-white/15 disabled:opacity-50"
          >
            {isMintInProgress ? "Minting…" : "Mint Test wLTC (10)"}
          </button>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.15 }}
        whileHover={{ scale: 1.01 }}
        className={`${cardGlass} shadow-glow`}
      >
        <div className="border-b border-white/10 p-4">
          <h2 className="text-lg font-semibold text-white">Deposit LTC</h2>
          <p className="mt-1 text-sm text-silver">Deposit wLTC to earn yield and receive ltLTC.</p>
        </div>
        <div className="p-4">
          <input
            type="text"
            placeholder="Amount (wLTC)"
            value={depositAmount}
            onChange={(e) => setDepositAmount(e.target.value)}
            className={`mb-3 w-full px-4 py-3 ${inputGlass}`}
          />
          {needsApproval ? (
            <button
              onClick={handleApprove}
              disabled={isApprovePending}
              className="w-full rounded-xl bg-electric/20 py-3 font-medium text-electric transition hover:bg-electric/30 disabled:opacity-50"
            >
              {isApprovePending ? "Approving…" : "Approve wLTC"}
            </button>
          ) : (
            <button
              onClick={handleDeposit}
              disabled={!depositAmount || isDepositPending}
              className="w-full rounded-xl bg-electric py-3 font-medium text-navy transition hover:opacity-90 disabled:opacity-50"
            >
              {isDepositPending ? "Depositing…" : "Deposit LTC"}
            </button>
          )}
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.2 }}
        whileHover={{ scale: 1.01 }}
        className={`${cardGlass} shadow-glow`}
      >
        <div className="border-b border-white/10 p-4">
          <h2 className="text-lg font-semibold text-white">Withdraw LTC</h2>
          <p className="mt-1 text-sm text-silver">Burn ltLTC to receive wLTC back.</p>
        </div>
        <div className="p-4">
          <input
            type="text"
            placeholder="Amount (ltLTC shares)"
            value={withdrawAmount}
            onChange={(e) => setWithdrawAmount(e.target.value)}
            className={`mb-3 w-full px-4 py-3 ${inputGlass}`}
          />
          <button
            onClick={handleWithdraw}
            disabled={!withdrawAmount || isWithdrawPending}
            className="w-full rounded-xl bg-white/10 py-3 font-medium text-white transition hover:bg-white/15 disabled:opacity-50"
          >
            {isWithdrawPending ? "Withdrawing…" : "Withdraw LTC"}
          </button>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.25 }}
        className={`${cardGlass} shadow-glow`}
      >
        <div className="border-b border-white/10 p-4">
          <h2 className="text-lg font-semibold text-white">Recent Activity</h2>
          <p className="mt-1 text-sm text-silver">Deposits and withdrawals.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/10 text-left text-silver">
                <th className="p-3 font-medium">Action</th>
                <th className="p-3 font-medium">Amount</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Time</th>
                <th className="p-3 font-medium">Tx</th>
              </tr>
            </thead>
            <tbody>
              {activities.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-silver">
                    No activity yet
                  </td>
                </tr>
              ) : (
                activities.map((a) => (
                  <tr key={a.id} className="border-b border-white/5 hover:bg-white/5">
                    <td className="p-3">
                      <span className="flex items-center gap-2">
                        {a.type === "Deposit" ? (
                          <span className="text-electric">↓</span>
                        ) : (
                          <span className="text-silver">↑</span>
                        )}
                        {a.type}
                      </span>
                    </td>
                    <td className="p-3 text-white">{a.amount} wLTC</td>
                    <td className="p-3">
                      <span className={a.status === "Success" ? "text-electric" : "text-amber-400"}>
                        {a.status}
                      </span>
                    </td>
                    <td className="p-3 text-silver">{a.timeLabel}</td>
                    <td className="p-3">
                      {getTxExplorerUrl(a.txHash, chainId) ? (
                        <a
                          href={getTxExplorerUrl(a.txHash, chainId)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-electric hover:underline"
                        >
                          {a.txHash.slice(0, 6)}…{a.txHash.slice(-4)}
                        </a>
                      ) : (
                        <span className="text-silver">{a.txHash.slice(0, 6)}…{a.txHash.slice(-4)}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
          </motion.div>
        )}

        {tab === "borrow" && (
          <motion.div
            key="borrow"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.2 }}
            className="space-y-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <motion.div
                whileHover={{ scale: 1.02 }}
                className={`${cardGlass} p-6 shadow-glow`}
              >
                <span className="text-sm font-medium text-silver">Borrow Capacity</span>
                <p className="mt-2 min-h-9 text-2xl font-semibold tabular-nums text-[#00f2ff]">
                  {borrowCapacity.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} LTC
                </p>
                <p className="mt-1 text-xs tabular-nums text-silver/80">80% LTV of your supplied balance ({userSupplyAssets.toFixed(4)} LTC)</p>
              </motion.div>
              <motion.div
                whileHover={{ scale: 1.02 }}
                className={`${cardGlass} p-6 shadow-glow`}
              >
                <Tooltip content={totalBorrowed !== undefined && totalBorrowed > BigInt(0) ? "Health Factor: Protocol has active borrows. Utilization affects supply and borrow APY. Per-user HF when borrow tracking is live." : "Health Factor: Safe (∞) when you have no borrows. Drops as your borrows approach your capacity; below 1.0 risks liquidation."}>
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-silver">
                    Health Factor
                    <svg className="h-3.5 w-3.5 text-silver/70" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                    </svg>
                  </span>
                </Tooltip>
                {totalBorrowed !== undefined && totalBorrowed > BigInt(0) ? (
                  <>
                    <p className="mt-2 flex items-center gap-2">
                      <span className="inline-block h-3 w-3 rounded-full bg-amber-500" aria-hidden />
                      <span className="text-xl font-semibold tabular-nums text-amber-400">Utilization {utilizationPct.toFixed(1)}%{poolDepleted ? " (Pool Depleted)" : ""}</span>
                    </p>
                    <p className="mt-1 text-xs text-silver/80">Borrows active — APY updated from pool utilization</p>
                  </>
                ) : (
                  <>
                    <p className="mt-2 flex items-center gap-2">
                      <span className="inline-block h-3 w-3 rounded-full bg-green-500" aria-hidden />
                      <span className="text-xl font-semibold text-green-400">Safe (∞)</span>
                    </p>
                    <p className="mt-1 text-xs text-silver/80">No borrows — no liquidation risk</p>
                  </>
                )}
              </motion.div>
            </div>
            <motion.div
              whileHover={{ scale: 1.01 }}
              className={`${cardGlass} shadow-glow`}
            >
              <div className="border-b border-white/10 p-4">
                <h2 className="text-lg font-semibold text-white">Borrow LTC</h2>
                <p className="mt-1 text-sm text-silver">Borrow against your supplied collateral. Borrow APY: <span className="tabular-nums text-[#00f2ff] font-medium">{borrowRatePct.toFixed(2)}%</span> (1.2× supply rate).</p>
              </div>
              <div className="p-4">
                <input
                  type="text"
                  placeholder="Amount (LTC)"
                  value={borrowAmount}
                  onChange={(e) => setBorrowAmount(e.target.value)}
                  className={`mb-3 w-full px-4 py-3 ${inputGlass}`}
                />
                <button
                  onClick={handleBorrow}
                  disabled={!borrowAmount || isBorrowPending}
                  className="w-full rounded-xl bg-[#00f2ff] py-3 font-medium text-navy transition hover:opacity-90 disabled:opacity-50"
                >
                  {isBorrowPending ? "Borrowing…" : "Borrow"}
                </button>
                <p className="mt-2 text-xs text-silver/80">Calls increaseBorrowed on the pool (testnet: open for testing).</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ProtocolAnalytics chainId={chainId ?? undefined} refreshTrigger={refreshTrigger} showSpinner={isRefreshingData} />
    </div>
  );
}

function BridgeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l4-4m-8 10H4m0 0l4 4m-4-4l4-4" />
    </svg>
  );
}

function BridgeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div className="absolute inset-0 bg-navy/80 backdrop-blur-sm" aria-hidden />
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          transition={{ type: "spring", damping: 25 }}
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-6 shadow-glow backdrop-blur-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#00f2ff]">
                <BridgeIcon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-lg font-semibold text-white">LitVM Canonical Bridge</h3>
                <span className="mt-1 inline-block rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-200/90">
                  Under Development
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-silver hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-silver">
            The official bridge between Litecoin Mainnet and LitVM L2 is currently being finalized by the LitVM Core Team. LitLend will provide native support as soon as the bridge goes live on Testnet.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <a
              href={LITVM_UPDATES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#00f2ff] py-3 font-medium text-navy transition hover:opacity-90"
            >
              Follow LitVM Updates
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 bg-white/5 py-3 px-4 font-medium text-silver transition hover:bg-white/10 hover:text-white"
            >
              Close
            </button>
          </div>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <main className="relative z-10 min-h-screen p-6 md:p-10">
      <div className="mx-auto max-w-2xl">
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 text-center"
        >
          <div className="mb-2 flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-silver backdrop-blur-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
              </span>
              <span>LTC/USD: </span>
              <span className="font-semibold tabular-nums text-[#00f2ff]">${LTC_USD_PRICE.toFixed(2)}</span>
              <span className="text-xs uppercase tracking-wide text-green-400/90">Live</span>
            </span>
            <button
              type="button"
              onClick={() => setBridgeOpen(true)}
              className="rounded-xl border border-electric/50 bg-electric/10 px-4 py-2 text-sm font-medium text-[#00f2ff] transition hover:bg-electric/20"
            >
              Bridge LTC
            </button>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">LitLend</h1>
          <p className="mt-2 text-silver">Liquid lending on LitVM — deposit wLTC, earn yield, hold ltLTC.</p>
        </motion.header>
        <BridgeModal open={bridgeOpen} onClose={() => setBridgeOpen(false)} />

        {!mounted ? (
          <div className="mb-6 flex justify-center">
            <div className="rounded-xl bg-white/5 px-6 py-3 text-silver backdrop-blur-sm">Loading…</div>
          </div>
        ) : (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mb-6 flex justify-center"
            >
              {!isConnected ? (
                <button
                  onClick={() => connect({ connector: connectors[0] })}
                  disabled={isPending}
                  className="rounded-xl bg-electric px-8 py-3 font-medium text-navy transition hover:opacity-90 disabled:opacity-50"
                >
                  {isPending ? "Connecting…" : "Connect Wallet"}
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-silver backdrop-blur-sm">
                    {address?.slice(0, 6)}…{address?.slice(-4)}
                  </span>
                  <button
                    onClick={() => disconnect()}
                    className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-silver backdrop-blur-sm transition hover:bg-white/10"
                  >
                    Disconnect
                  </button>
                </div>
              )}
            </motion.div>

            {isConnected && <DepositWithdraw />}
          </>
        )}
      </div>
    </main>
  );
}
