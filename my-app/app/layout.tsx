import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Polymarket Arbitrage Bot",
  description: "Production-ready arbitrage bot for Polymarket 15-minute BTC/ETH/SOL prediction markets",
  keywords: ["polymarket", "arbitrage", "crypto", "trading", "btc", "eth", "sol"],
  authors: [{ name: "Arbitrage Bot" }],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${inter.variable} font-sans antialiased bg-black text-zinc-100`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
