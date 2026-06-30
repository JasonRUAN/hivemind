"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Ban,
  CheckCircle2,
  ExternalLink,
  Gauge,
  MessageSquare,
  Trash2,
  Wallet2,
  X,
} from "lucide-react";

import { AGENTS } from "@/lib/agents/roles";
import type {
  AgentRole,
  RiskVerdict,
  TeamScore,
  TradeOutcome,
  TradeProposal,
} from "@/lib/agents/types";
import { num, shortHash, usd } from "@/lib/format";
import {
  clearDecisions,
  loadDecisions,
  type StoredDecision,
} from "@/lib/ledger-store";
import { useWallet } from "@/lib/wallet/wallet-context";

interface PortfolioResponse {
  injectiveAddress: string | null;
  walletConfigured: boolean;
  totalUsd: number;
  navPerShare: number;
  inceptionCapital: number;
  balances: { symbol: string; amount: number; usdValue: number; location: string }[];
  positions: {
    ticker: string;
    direction: string;
    quantity: number;
    entryPrice: number;
    markPrice: number;
    unrealizedPnl: number;
  }[];
}

export function LedgerView() {
  const { injectiveAddress } = useWallet();
  const [portfolio, setPortfolio] = useState<PortfolioResponse | null>(null);
  const [decisions, setDecisions] = useState<StoredDecision[]>([]);
  const [loading, setLoading] = useState(true);
  const [replay, setReplay] = useState<StoredDecision | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDecisions(loadDecisions());
  }, []);

  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      setLoading(true);
      if (!injectiveAddress) {
        if (active) {
          setPortfolio(null);
          setLoading(false);
        }
        return;
      }
      try {
        const res = await fetch(
          `/api/portfolio?address=${encodeURIComponent(injectiveAddress)}`,
        );
        const data = await res.json();
        if (active) setPortfolio(data);
      } catch {
        if (active) setPortfolio(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, [injectiveAddress]);

  const scoreSeries = useMemo(
    () =>
      [...decisions]
        .reverse()
        .map((d) =>
          d.score
            ? (d.score.research + d.score.strategy + d.score.risk + d.score.execution) /
              4
            : 0,
        ),
    [decisions],
  );

  const onChainCount = decisions.filter((d) => d.trade?.txHash).length;

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          label="基金净值 / 份"
          value={loading ? "…" : (portfolio?.navPerShare ?? 1).toFixed(4)}
        />
        <SummaryCard
          label="可用资产估值"
          value={loading ? "…" : usd(portfolio?.totalUsd ?? 0)}
        />
        <SummaryCard label="决策轮次" value={`${decisions.length}`} />
        <SummaryCard label="真实上链交易" value={`${onChainCount}`} accent />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        {/* Wallet + positions */}
        <div className="space-y-6">
          <div className="glass rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-haze">
              <Wallet2 className="h-4 w-4" /> 我的钱包
            </div>
            {portfolio?.injectiveAddress ? (
              <div className="mt-3 break-all rounded-xl border border-line bg-white/50 px-3 py-2 font-mono text-xs text-ink-soft">
                {portfolio.injectiveAddress}
              </div>
            ) : (
              <p className="mt-3 text-sm text-haze">
                请在右上角连接 MetaMask 钱包，连接后将显示你在 Injective
                测试网的余额与持仓。
              </p>
            )}
            {portfolio?.balances && portfolio.balances.length > 0 && (
              <div className="mt-4 space-y-2">
                {portfolio.balances.map((b, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="font-semibold text-ink">
                      {b.symbol}
                      <span className="ml-2 text-xs text-haze">{b.location}</span>
                    </span>
                    <span className="text-ink-soft">
                      {num(b.amount, 4)}{" "}
                      <span className="text-haze">≈ {usd(b.usdValue)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass rounded-2xl p-5">
            <div className="text-xs font-semibold uppercase tracking-[0.25em] text-haze">
              当前持仓
            </div>
            {portfolio?.positions && portfolio.positions.length > 0 ? (
              <div className="mt-3 space-y-3">
                {portfolio.positions.map((p, i) => (
                  <div key={i} className="rounded-xl border border-line p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-ink">
                        {p.ticker}
                      </span>
                      <span
                        className={
                          p.direction === "long"
                            ? "text-[var(--color-auditor)]"
                            : "text-[var(--color-risk)]"
                        }
                      >
                        {p.direction === "long" ? "多" : "空"} · {num(p.quantity, 4)}
                      </span>
                    </div>
                    <div className="mt-1 flex justify-between text-xs text-haze">
                      <span>入场 {num(p.entryPrice, 2)}</span>
                      <span>标记 {num(p.markPrice, 2)}</span>
                      <span
                        className={
                          p.unrealizedPnl >= 0
                            ? "text-[var(--color-auditor)]"
                            : "text-[var(--color-risk)]"
                        }
                      >
                        {p.unrealizedPnl >= 0 ? "+" : ""}
                        {usd(p.unrealizedPnl)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-haze">暂无链上持仓。</p>
            )}
          </div>

          {scoreSeries.length > 1 && (
            <div className="glass rounded-2xl p-5">
              <div className="text-xs font-semibold uppercase tracking-[0.25em] text-haze">
                团队评分趋势
              </div>
              <Sparkline values={scoreSeries} />
            </div>
          )}
        </div>

        {/* Decision history */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold uppercase tracking-[0.25em] text-haze">
              决策历史
            </div>
            {decisions.length > 0 && (
              <button
                onClick={() => {
                  clearDecisions();
                  setDecisions([]);
                }}
                className="inline-flex items-center gap-1 text-xs text-haze transition hover:text-[var(--color-risk)]"
              >
                <Trash2 className="h-3.5 w-3.5" /> 清空
              </button>
            )}
          </div>

          {decisions.length === 0 ? (
            <p className="mt-4 text-sm text-haze">
              暂无决策记录。前往
              <span className="text-[var(--color-brand)]"> 决策战情室 </span>
              召开一次会议后，记录会出现在这里。
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {decisions.map((d) => (
                <DecisionRow key={d.id} d={d} onReplay={setReplay} />
              ))}
            </div>
          )}
        </div>
      </div>

      {replay && (
        <DebateReplayModal d={replay} onClose={() => setReplay(null)} />
      )}
    </div>
  );
}

function DecisionRow({
  d,
  onReplay,
}: {
  d: StoredDecision;
  onReplay: (d: StoredDecision) => void;
}) {
  const approve = d.verdict?.decision === "APPROVE";
  const hasTranscript = (d.transcript?.length ?? 0) > 0;
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {approve ? (
            <CheckCircle2 className="h-4 w-4 text-[var(--color-auditor)]" />
          ) : (
            <Ban className="h-4 w-4 text-[var(--color-risk)]" />
          )}
          <span className="font-display font-bold text-ink">
            {d.proposal?.ticker ?? "—"}
          </span>
          {d.proposal && (
            <span
              className={`text-xs font-semibold ${
                d.proposal.direction === "long"
                  ? "text-[var(--color-auditor)]"
                  : "text-[var(--color-risk)]"
              }`}
            >
              {d.proposal.direction === "long" ? "做多" : "做空"}
            </span>
          )}
        </div>
        <span className="text-xs text-haze">
          {new Date(d.ts).toLocaleString("zh-CN")}
        </span>
      </div>

      <div className="mt-2 text-sm text-ink-soft">
        {d.verdict?.reasons?.[0] ?? d.proposal?.thesis ?? ""}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-haze">
        {d.proposal && (
          <span>
            名义 {usd(d.proposal.notionalUsd)} · {d.proposal.leverage}x
          </span>
        )}
        <span
          className={
            approve ? "text-[var(--color-auditor)]" : "text-[var(--color-risk)]"
          }
        >
          {approve ? "已批准" : "已否决"}
          {d.verdict?.hardBlocked ? "（硬约束）" : ""}
        </span>
        {d.trade?.txHash ? (
          <a
            href={d.trade.explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[var(--color-trader)] hover:underline"
          >
            {shortHash(d.trade.txHash, 8, 6)}
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : d.trade && !d.trade.ok ? (
          <span className="text-[var(--color-risk)]">执行失败</span>
        ) : null}
      </div>

      {hasTranscript ? (
        <button
          onClick={() => onReplay(d)}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-line bg-white/50 px-3 py-1.5 text-xs font-semibold text-[var(--color-brand)] transition hover:border-[var(--color-brand)]"
        >
          <MessageSquare className="h-3.5 w-3.5" /> 查看辩论过程
        </button>
      ) : (
        <div className="mt-3 text-xs text-haze">
          该记录早于辩论留存功能，无完整辩论过程。
        </div>
      )}
    </div>
  );
}

function stripJson(text: string): string {
  return text
    .replace(/```json[\s\S]*?```/gi, "")
    .replace(/```[\s\S]*?```/g, "")
    .trim();
}

function DebateReplayModal({
  d,
  onClose,
}: {
  d: StoredDecision;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const turns = d.transcript ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm sm:p-8"
      onClick={onClose}
    >
      <div
        className="glass relative my-auto w-full max-w-3xl rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--color-brand)]">
              Debate Replay
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-ink">
              辩论过程回放 · {d.proposal?.ticker ?? "—"}
            </h2>
            <p className="mt-0.5 text-xs text-haze">
              {new Date(d.ts).toLocaleString("zh-CN")}
              {d.focusTicker ? ` · 关注 ${d.focusTicker}` : ""}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line text-haze transition hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 max-h-[70vh] space-y-4 overflow-y-auto pr-1">
          {turns.map((turn, i) => (
            <div key={i}>
              <ReplayBubble role={turn.role} content={turn.content} />
              {turn.role === "strategist" && d.proposal && (
                <div className="mt-4">
                  <ReplayProposal data={d.proposal} />
                </div>
              )}
              {turn.role === "risk" && d.verdict && (
                <div className="mt-4">
                  <ReplayVerdict data={d.verdict} />
                </div>
              )}
              {turn.role === "trader" && d.trade && (
                <div className="mt-4">
                  <ReplayTrade data={d.trade} />
                </div>
              )}
              {turn.role === "auditor" && d.score && (
                <div className="mt-4">
                  <ReplayScore data={d.score} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ReplayBubble({ role, content }: { role: AgentRole; content: string }) {
  const agent = AGENTS[role];
  return (
    <div
      className="rounded-2xl border border-line bg-white/50 p-4"
      style={{ borderLeft: `3px solid ${agent.accent}` }}
    >
      <div className="flex items-center gap-3">
        <span
          className="grid h-9 w-9 place-items-center rounded-lg font-display text-xs font-bold text-white"
          style={{ background: agent.accent }}
        >
          {agent.glyph}
        </span>
        <div>
          <span className="font-display text-sm font-bold text-ink">
            {agent.name}
          </span>
          <span
            className="ml-2 text-xs font-semibold uppercase tracking-wider"
            style={{ color: agent.accent }}
          >
            {agent.title}
          </span>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-ink-soft">
        {stripJson(content)}
      </p>
    </div>
  );
}

function ReplayProposal({ data }: { data: TradeProposal }) {
  const long = data.direction === "long";
  return (
    <div
      className="rounded-2xl border border-line bg-white/50 p-5"
      style={{ borderLeft: "3px solid var(--color-strategist)" }}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-strategist)]">
          交易提案
        </span>
        <span className="text-xs text-haze">
          置信度 {num((data.confidence ?? 0) * 100, 0)}%
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className="font-display text-xl font-bold text-ink">
          {data.ticker}
        </span>
        <span
          className={`rounded-md px-2 py-0.5 text-sm font-bold ${
            long
              ? "bg-emerald-500/10 text-[var(--color-auditor)]"
              : "bg-red-500/10 text-[var(--color-risk)]"
          }`}
        >
          {long ? "做多 LONG" : "做空 SHORT"}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <ReplayField label="名义本金" value={usd(data.notionalUsd)} />
        <ReplayField label="杠杆" value={`${data.leverage}x`} />
        <ReplayField label="论点" value={data.thesis} wide />
      </div>
    </div>
  );
}

function ReplayVerdict({ data }: { data: RiskVerdict }) {
  const approve = data.decision === "APPROVE";
  return (
    <div
      className="rounded-2xl border border-line bg-white/50 p-5"
      style={{
        borderLeft: `3px solid ${
          approve ? "var(--color-auditor)" : "var(--color-risk)"
        }`,
      }}
    >
      <div className="flex items-center gap-3">
        {approve ? (
          <CheckCircle2 className="h-6 w-6 text-[var(--color-auditor)]" />
        ) : (
          <Ban className="h-6 w-6 text-[var(--color-risk)]" />
        )}
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-haze">
            风控官裁决
          </div>
          <div
            className={`font-display text-lg font-bold ${
              approve ? "text-[var(--color-auditor)]" : "text-[var(--color-risk)]"
            }`}
          >
            {approve ? "批准执行 APPROVE" : "一票否决 VETO"}
            {data.hardBlocked && (
              <span className="ml-2 rounded bg-red-500/10 px-2 py-0.5 text-xs">
                硬约束强制
              </span>
            )}
          </div>
        </div>
      </div>
      <ul className="mt-3 space-y-1.5 text-sm text-ink-soft">
        {data.reasons.map((r, i) => (
          <li key={i} className="flex gap-2">
            <span className="text-haze">·</span>
            {r}
          </li>
        ))}
      </ul>
      {approve && data.adjustedNotionalUsd != null && (
        <div className="mt-3 text-sm text-ink-soft">
          风控调整后名义本金：
          <span className="font-semibold text-ink">
            {usd(data.adjustedNotionalUsd)}
          </span>
        </div>
      )}
    </div>
  );
}

function ReplayTrade({ data }: { data: TradeOutcome }) {
  return (
    <div
      className="rounded-2xl border border-line bg-white/50 p-5"
      style={{ borderLeft: "3px solid var(--color-trader)" }}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-trader)]">
          链上执行
        </span>
        {data.txHash ? (
          <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-[var(--color-auditor)]">
            真实上链
          </span>
        ) : (
          <span className="rounded bg-red-500/10 px-2 py-0.5 text-xs font-semibold text-[var(--color-risk)]">
            执行失败
          </span>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <ReplayField label="标的" value={data.ticker} />
        <ReplayField
          label="方向"
          value={data.direction === "long" ? "做多" : "做空"}
        />
        <ReplayField label="数量" value={num(data.quantity, 4)} />
        <ReplayField
          label="价格"
          value={num(data.price, data.price > 100 ? 2 : 4)}
        />
      </div>
      {data.txHash && (
        <a
          href={data.explorerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-line bg-white/60 px-3 py-2 font-mono text-xs text-[var(--color-trader)] transition hover:border-[var(--color-trader)]"
        >
          {shortHash(data.txHash, 10, 8)}
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
      {data.error && (
        <p className="mt-3 text-sm text-[var(--color-risk)]">{data.error}</p>
      )}
    </div>
  );
}

function ReplayScore({ data }: { data: TeamScore }) {
  const rows: [string, number][] = [
    ["研究", data.research],
    ["策略", data.strategy],
    ["风控", data.risk],
    ["执行", data.execution],
  ];
  return (
    <div
      className="rounded-2xl border border-line bg-white/50 p-5"
      style={{ borderLeft: "3px solid var(--color-auditor)" }}
    >
      <div className="flex items-center gap-2">
        <Gauge className="h-5 w-5 text-[var(--color-auditor)]" />
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-auditor)]">
          审计员复盘评分
        </span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink-soft">{label}</span>
              <span className="font-display font-bold text-ink">
                {value ?? 0}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[var(--color-brand)] to-[var(--color-auditor)]"
                style={{
                  width: `${Math.min(100, Math.max(0, value ?? 0))}%`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-ink-soft">{data.summary}</p>
    </div>
  );
}

function ReplayField({
  label,
  value,
  wide,
}: {
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "col-span-2 sm:col-span-1" : ""}>
      <div className="text-xs text-haze">{label}</div>
      <div className="mt-0.5 font-semibold text-ink">{value}</div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="text-xs font-semibold uppercase tracking-[0.2em] text-haze">
        {label}
      </div>
      <div
        className={`mt-2 font-display text-2xl font-bold ${
          accent ? "text-[var(--color-trader)]" : "text-ink"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const w = 280;
  const h = 60;
  const max = Math.max(100, ...values);
  const min = Math.min(0, ...values);
  const range = max - min || 1;
  const points = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / range) * h;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 h-16 w-full">
      <defs>
        <linearGradient id="spark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke="var(--color-brand)"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <polygon
        points={`0,${h} ${points.join(" ")} ${w},${h}`}
        fill="url(#spark)"
      />
    </svg>
  );
}
