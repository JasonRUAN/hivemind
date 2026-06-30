import { TrendingUp } from "lucide-react";

import type { MarketSnapshot } from "@/lib/injective/market";
import { num } from "@/lib/format";

export function MarketBoard({ markets }: { markets: MarketSnapshot[] }) {
  if (markets.length === 0) {
    return (
      <div className="glass rounded-2xl p-6 text-sm text-ink-soft">
        当前无可展示的活跃市场。
      </div>
    );
  }

  return (
    <div className="glass overflow-hidden rounded-2xl">
      <div className="grid grid-cols-[1.4fr_1fr_0.9fr_0.9fr_0.9fr] gap-2 border-b border-line px-5 py-3 text-xs font-semibold uppercase tracking-wider text-haze">
        <span>市场</span>
        <span className="text-right">标记价</span>
        <span className="text-right">价差(bps)</span>
        <span className="text-right">Taker 费率</span>
        <span className="text-right">流动性</span>
      </div>
      <div className="divide-y divide-line">
        {markets.map((m) => {
          const tight = m.spreadBps <= 50;
          return (
            <div
              key={m.marketId}
              className="grid grid-cols-[1.4fr_1fr_0.9fr_0.9fr_0.9fr] items-center gap-2 px-5 py-3 text-sm transition hover:bg-white/40"
            >
              <span className="flex items-center gap-2 font-semibold text-ink">
                <TrendingUp className="h-4 w-4 text-[var(--color-brand)]" />
                {m.ticker}
              </span>
              <span className="text-right font-display font-semibold text-ink">
                {num(m.markPrice, m.markPrice > 100 ? 2 : 4)}
              </span>
              <span
                className={`text-right font-semibold ${
                  tight ? "text-[var(--color-auditor)]" : "text-[var(--color-risk)]"
                }`}
              >
                {num(m.spreadBps, 1)}
              </span>
              <span className="text-right text-ink-soft">
                {num(m.takerFeeRate * 100, 3)}%
              </span>
              <span className="text-right text-ink-soft">
                <span className="inline-flex h-1.5 w-16 overflow-hidden rounded-full bg-line align-middle">
                  <span
                    className="h-full rounded-full bg-gradient-to-r from-[var(--color-brand)] to-[var(--color-brand-2)]"
                    style={{
                      width: `${Math.min(100, (m.liquidityScore / 200) * 100)}%`,
                    }}
                  />
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
