"use client";

import { useEffect, useState } from "react";
import { Wallet } from "lucide-react";

import { usd } from "@/lib/format";
import { useWallet } from "@/lib/wallet/wallet-context";

interface PortfolioResponse {
  injectiveAddress: string | null;
  totalUsd: number;
  navPerShare: number;
  positions: unknown[];
}

export function TreasuryPanel({
  inceptionCapital,
}: {
  inceptionCapital: number;
}) {
  const { injectiveAddress, status } = useWallet();
  const [portfolio, setPortfolio] = useState<PortfolioResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!injectiveAddress) {
        setPortfolio(null);
        return;
      }
      setLoading(true);
      try {
        const res = await fetch(
          `/api/portfolio?address=${encodeURIComponent(injectiveAddress)}`,
        );
        const d = await res.json();
        if (active) setPortfolio(d);
      } catch {
        if (active) setPortfolio(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [injectiveAddress]);

  const connected = status === "connected" && Boolean(injectiveAddress);
  const totalUsd = portfolio?.totalUsd ?? 0;
  const navPerShare = connected
    ? inceptionCapital > 0
      ? totalUsd / inceptionCapital
      : 1
    : 1;

  return (
    <div className="glass rounded-3xl p-7">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.25em] text-haze">
          我的账户 NAV
        </span>
        <Wallet className="h-4 w-4 text-haze" />
      </div>
      <div className="mt-3 flex items-end gap-2">
        <span className="font-display text-5xl font-bold tracking-tight text-ink">
          {loading ? "…" : navPerShare.toFixed(4)}
        </span>
        <span className="mb-2 text-sm font-semibold text-haze">/ 份</span>
      </div>
      <div className="mt-1 text-sm text-ink-soft">
        基准本金 {usd(inceptionCapital, 0)}
      </div>

      <div className="my-5 h-px w-full bg-line" />

      <div className="space-y-3 text-sm">
        <Row label="可用资产估值" value={connected ? usd(totalUsd) : "—"} />
        <Row
          label="链上持仓"
          value={connected ? `${portfolio?.positions?.length ?? 0} 个` : "—"}
        />
        <Row
          label="交易钱包"
          value={connected ? "已连接" : "未连接"}
          tone={connected ? "ok" : "warn"}
        />
      </div>

      {connected && injectiveAddress ? (
        <div className="mt-5 break-all rounded-xl border border-line bg-white/50 px-3 py-2 font-mono text-xs text-ink-soft">
          {injectiveAddress}
        </div>
      ) : (
        <p className="mt-4 text-xs leading-relaxed text-haze">
          在右上角连接 MetaMask 钱包，并准备少量 INJ（付 gas）与
          USDC（作保证金），即可让团队用你的钱包真实下单。
        </p>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "ok" | "warn";
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink-soft">{label}</span>
      <span
        className={`font-semibold ${
          tone === "warn"
            ? "text-[var(--color-risk)]"
            : tone === "ok"
              ? "text-[var(--color-auditor)]"
              : "text-ink"
        }`}
      >
        {value}
      </span>
    </div>
  );
}
