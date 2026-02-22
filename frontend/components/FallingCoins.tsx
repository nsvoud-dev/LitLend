"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";

// Use CoinGecko CDN (allows hotlinking). Or replace with /litecoin-logo.png for a local image in public/
const COIN_IMAGE_URL =
  "https://assets.coingecko.com/coins/images/2/small/litecoin.png";
const COIN_COUNT = 36;
const COIN_SIZES = [24, 32, 40] as const;

function useSeededRandom(seed: number) {
  return useMemo(() => {
    const s = Math.sin(seed * 9999) * 10000;
    return s - Math.floor(s);
  }, [seed]);
}

function FallingCoin({ index }: { index: number }) {
  const r = useSeededRandom(index);
  const r2 = useSeededRandom(index + 100);
  const r3 = useSeededRandom(index + 200);
  const r4 = useSeededRandom(index + 300);
  const r5 = useSeededRandom(index + 400);

  const startX = useMemo(() => `${r * 100}vw`, [r]);
  const delay = useMemo(() => r2 * 8, [r2]);
  const duration = useMemo(() => 12 + r3 * 8, [r3]);
  const size = useMemo(
    () => COIN_SIZES[Math.floor(r4 * COIN_SIZES.length)],
    [r4]
  );
  const opacity = useMemo(() => 0.3 + r5 * 0.3, [r5]);

  return (
    <motion.div
      className="absolute"
      style={{
        left: startX,
        top: -size,
        width: size,
        height: size,
        opacity,
      }}
      initial={{ y: 0 }}
      animate={{ y: "100vh" }}
      transition={{
        duration,
        delay,
        repeat: Infinity,
        ease: "linear",
      }}
    >
      <img
        src={COIN_IMAGE_URL}
        alt=""
        className="h-full w-full select-none object-contain"
        draggable={false}
      />
    </motion.div>
  );
}

export default function FallingCoins() {
  const indices = useMemo(() => Array.from({ length: COIN_COUNT }, (_, i) => i), []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[1] h-full w-full overflow-hidden"
      style={{ height: "100%", width: "100%" }}
      aria-hidden
    >
      {indices.map((i) => (
        <FallingCoin key={i} index={i} />
      ))}
    </div>
  );
}
