"use client";

import { useState, useRef, useEffect } from "react";

export default function Tooltip({
  content,
  children,
  className = "",
}: {
  content: string;
  children: React.ReactNode;
  className?: string;
}) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  return (
    <span
      ref={ref}
      className={`relative inline-flex cursor-help ${className}`}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          className="absolute bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-navy-light px-2.5 py-1.5 text-xs text-silver shadow-xl"
          role="tooltip"
        >
          {content}
        </span>
      )}
    </span>
  );
}
