import type { Metadata } from "next";
import { Orbitron, Rajdhani } from "next/font/google";

import { SiteNav } from "@/components/site-nav";
import { WalletProvider } from "@/lib/wallet/wallet-context";
import "./globals.css";

const orbitron = Orbitron({
  variable: "--font-orbitron",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
});

const rajdhani = Rajdhani({
  variable: "--font-rajdhani",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Hivemind · 多 Agent 协作链上对冲基金",
  description:
    "五个专精 AI Agent 组成的链上自治对冲基金：分工协作、辩论制衡、风控否决，并在 Injective 上真实执行与上链审计。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      className={`${orbitron.variable} ${rajdhani.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <WalletProvider>
          <div className="backdrop" aria-hidden />
          <SiteNav />
          <main className="flex-1">{children}</main>
        </WalletProvider>
      </body>
    </html>
  );
}
