import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import FallingCoins from "@/components/FallingCoins";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "LitLend — Liquid Lending on LitVM",
  description: "Deposit wLTC, earn yield. Receive ltLTC.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased">
        {/* Background layer (z-0) so coins can sit above it */}
        <div className="fixed inset-0 z-0 bg-navy" aria-hidden />
        <FallingCoins />
        <div className="relative z-10">
          <Providers>{children}</Providers>
        </div>
      </body>
    </html>
  );
}
