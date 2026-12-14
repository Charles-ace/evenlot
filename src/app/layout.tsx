import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono } from "next/font/google";
import { APP_NAME } from "@/lib/config";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${APP_NAME} — Autonomous Solana LST Tax-Loss Harvesting`,
  description:
    "Deterministic tax compliance and automated LST-to-LST loss harvesting on Solana. Grounded in CoinGecko market data, Jupiter Swap v2 quotes, and scoped SPL ApproveChecked delegation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${dmSans.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#fefefc] text-[#0c1424] antialiased selection:bg-[#c7175f] selection:text-white">
        {children}
      </body>
    </html>
  );
}
