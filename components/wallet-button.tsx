"use client";

import { useState } from "react";
import { Droplets, Loader2, LogOut, Wallet } from "lucide-react";

import { faucetUrl } from "@/lib/config";
import { shortHash } from "@/lib/format";
import { useWallet } from "@/lib/wallet/wallet-context";

export function WalletButton() {
  const {
    status,
    injectiveAddress,
    hasMetamask,
    error,
    connect,
    disconnect,
  } = useWallet();
  const [copied, setCopied] = useState(false);

  const openFaucet = () => {
    if (injectiveAddress) {
      void navigator.clipboard?.writeText(injectiveAddress).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      });
    }
    window.open(faucetUrl, "_blank", "noopener,noreferrer");
  };

  if (status === "connected" && injectiveAddress) {
    return (
      <div className="flex items-center gap-2">
        <button
          onClick={openFaucet}
          title="复制地址并打开测试网水龙头"
          className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-2 text-xs font-semibold text-ink-soft transition hover:text-[var(--color-brand)]"
        >
          <Droplets className="h-3.5 w-3.5" />
          {copied ? "已复制地址" : "领测试币"}
        </button>
        <span className="inline-flex items-center gap-2 rounded-lg border border-line bg-white/50 px-3 py-2 font-mono text-xs text-ink">
          <span className="live-dot inline-block h-2 w-2 rounded-full bg-[var(--color-auditor)]" />
          {shortHash(injectiveAddress, 9, 5)}
        </span>
        <button
          onClick={() => void disconnect()}
          title="断开连接"
          className="grid h-9 w-9 place-items-center rounded-lg border border-line text-ink-soft transition hover:text-[var(--color-risk)]"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (!hasMetamask) {
    return (
      <a
        href="https://metamask.io/download/"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-brand)] to-[var(--color-brand-2)] px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20"
      >
        <Wallet className="h-4 w-4" /> 安装 MetaMask
      </a>
    );
  }

  return (
    <div className="flex flex-col items-end">
      <button
        onClick={() => void connect()}
        disabled={status === "connecting"}
        className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-brand)] to-[var(--color-brand-2)] px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:shadow-indigo-500/40 disabled:opacity-60"
      >
        {status === "connecting" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> 连接中…
          </>
        ) : (
          <>
            <Wallet className="h-4 w-4" /> 连接 MetaMask
          </>
        )}
      </button>
      {error && (
        <span className="mt-1 max-w-[220px] truncate text-[11px] text-[var(--color-risk)]">
          {error}
        </span>
      )}
    </div>
  );
}
