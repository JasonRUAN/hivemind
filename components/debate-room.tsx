"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Ban,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Loader2,
  Play,
  ShieldAlert,
  Sparkles,
  Wallet,
} from "lucide-react";

import { AGENTS } from "@/lib/agents/roles";
import { MAX_LEVERAGE, MIN_NOTIONAL_USD } from "@/lib/agents/limits";
import {
  POSITION_MODE_LABELS,
  type PositionMode,
  resolvePositionPrefs,
} from "@/lib/agents/position-prefs";
import type {
  AgentRole,
  ExecuteIntent,
  RiskVerdict,
  TeamScore,
  TradeOutcome,
  TradeProposal,
} from "@/lib/agents/types";
import { explorerTxUrl } from "@/lib/config";
import { num, shortHash, usd } from "@/lib/format";
import { saveDecision, type DebateTurn } from "@/lib/ledger-store";
import type { PreparedTrade } from "@/lib/injective/trade";
import { useWallet } from "@/lib/wallet/wallet-context";

type TimelineItem =
  | { kind: "bubble"; id: string; role: AgentRole; content: string; done: boolean }
  | { kind: "proposal"; id: string; data: TradeProposal }
  | { kind: "verdict"; id: string; data: RiskVerdict }
  | { kind: "trade"; id: string; data: TradeOutcome }
  | { kind: "score"; id: string; data: TeamScore };

interface MarketLite {
  ticker: string;
  marketId: string;
  markPrice: number;
  spreadBps: number;
}

type Status = "idle" | "running" | "done" | "error";

let counter = 0;
const uid = () => `${Date.now()}-${counter++}`;

export function DebateRoom() {
  const wallet = useWallet();
  const { injectiveAddress, executeTrade } = wallet;
  const connected = wallet.status === "connected" && Boolean(injectiveAddress);

  const [markets, setMarkets] = useState<MarketLite[]>([]);
  const [focus, setFocus] = useState<string>("");
  const [positionMode, setPositionMode] = useState<PositionMode>("standard");
  const [customNotionalUsd, setCustomNotionalUsd] = useState<string>("50");
  const [customMaxLeverage, setCustomMaxLeverage] = useState<string>("2");
  const [treasuryUsd, setTreasuryUsd] = useState<number | null>(null);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);

  const collected = useRef<{
    proposal?: TradeProposal;
    verdict?: RiskVerdict;
    trade?: TradeOutcome;
    score?: TeamScore;
    transcript: DebateTurn[];
  }>({ transcript: [] });
  const executionRef = useRef<Promise<void> | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/market")
      .then((r) => r.json())
      .then((d) => setMarkets(d.markets ?? []))
      .catch(() => setMarkets([]));
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!injectiveAddress) {
        setTreasuryUsd(null);
        return;
      }
      setPortfolioLoading(true);
      try {
        const res = await fetch(
          `/api/portfolio?address=${encodeURIComponent(injectiveAddress)}`,
        );
        const d = await res.json();
        if (active) setTreasuryUsd(Number(d.totalUsd) || 0);
      } catch {
        if (active) setTreasuryUsd(null);
      } finally {
        if (active) setPortfolioLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [injectiveAddress]);

  const resolvedPrefs = useMemo(() => {
    const treasury = treasuryUsd ?? 0;
    return resolvePositionPrefs(
      {
        mode: positionMode,
        customNotionalUsd:
          positionMode === "custom" ? Number(customNotionalUsd) : undefined,
        customMaxLeverage:
          positionMode === "custom" ? Number(customMaxLeverage) : undefined,
      },
      treasury,
    );
  }, [
    positionMode,
    customNotionalUsd,
    customMaxLeverage,
    treasuryUsd,
  ]);

  const estimatedMarginUsd =
    resolvedPrefs.targetNotionalUsd /
    Math.max(1, resolvedPrefs.maxLeverageHint);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [timeline]);

  const runExecution = useCallback(
    async (intent: ExecuteIntent) => {
      const itemId = uid();
      const fallbackMargin = intent.notionalUsd / Math.max(1, intent.leverage);

      setTimeline((t) => [
        ...t,
        {
          kind: "trade",
          id: itemId,
          data: {
            ok: false,
            pending: true,
            ticker: intent.ticker,
            direction: intent.direction,
            quantity: 0,
            price: 0,
            notionalUsd: intent.notionalUsd,
            marginUsd: fallbackMargin,
            leverage: intent.leverage,
          },
        },
      ]);

      const update = (patch: Partial<TradeOutcome>) =>
        setTimeline((t) =>
          t.map((it) =>
            it.kind === "trade" && it.id === itemId
              ? { ...it, data: { ...it.data, ...patch } }
              : it,
          ),
        );

      try {
        if (!injectiveAddress) {
          throw new Error("请先连接 MetaMask 钱包再执行交易。");
        }

        const res = await fetch("/api/trade/prepare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...intent, injectiveAddress }),
        });
        const data = await res.json();
        if (!data.ok) {
          throw new Error(data.error || "下单参数准备失败。");
        }

        const prepared = data.prepared as PreparedTrade;
        update({
          price: prepared.summary.price,
          quantity: prepared.summary.quantity,
          marginUsd: prepared.summary.marginUsd,
        });

        const { txHash } = await executeTrade(prepared);
        const outcome: TradeOutcome = {
          ok: true,
          pending: false,
          txHash,
          explorerUrl: explorerTxUrl(txHash),
          ticker: prepared.summary.ticker,
          direction: prepared.summary.direction,
          quantity: prepared.summary.quantity,
          price: prepared.summary.price,
          notionalUsd: prepared.summary.notionalUsd,
          marginUsd: prepared.summary.marginUsd,
          leverage: prepared.summary.leverage,
        };
        update(outcome);
        collected.current.trade = outcome;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const outcome: TradeOutcome = {
          ok: false,
          pending: false,
          error: message,
          ticker: intent.ticker,
          direction: intent.direction,
          quantity: 0,
          price: 0,
          notionalUsd: intent.notionalUsd,
          marginUsd: fallbackMargin,
          leverage: intent.leverage,
        };
        update(outcome);
        collected.current.trade = outcome;
      }
    },
    [injectiveAddress, executeTrade],
  );

  const handleEvent = useCallback((ev: Record<string, unknown>) => {
    const type = ev.type as string;
    switch (type) {
      case "phase":
        setTimeline((t) => [
          ...t,
          {
            kind: "bubble",
            id: uid(),
            role: ev.role as AgentRole,
            content: "",
            done: false,
          },
        ]);
        break;
      case "token":
        setTimeline((t) => {
          const copy = [...t];
          for (let i = copy.length - 1; i >= 0; i--) {
            const item = copy[i];
            if (item.kind === "bubble" && item.role === ev.role && !item.done) {
              copy[i] = { ...item, content: item.content + (ev.delta as string) };
              break;
            }
          }
          return copy;
        });
        break;
      case "message": {
        const finalContent = ev.content as string;
        if (finalContent) {
          collected.current.transcript.push({
            role: ev.role as AgentRole,
            content: finalContent,
          });
        }
        setTimeline((t) => {
          const copy = [...t];
          for (let i = copy.length - 1; i >= 0; i--) {
            const item = copy[i];
            if (item.kind === "bubble" && item.role === ev.role && !item.done) {
              copy[i] = {
                ...item,
                content: finalContent || item.content,
                done: true,
              };
              break;
            }
          }
          return copy;
        });
        break;
      }
      case "proposal":
        collected.current.proposal = ev.data as TradeProposal;
        setTimeline((t) => [
          ...t,
          { kind: "proposal", id: uid(), data: ev.data as TradeProposal },
        ]);
        break;
      case "verdict":
        collected.current.verdict = ev.data as RiskVerdict;
        setTimeline((t) => [
          ...t,
          { kind: "verdict", id: uid(), data: ev.data as RiskVerdict },
        ]);
        break;
      case "execute":
        executionRef.current = runExecution(ev.data as ExecuteIntent);
        break;
      case "score":
        collected.current.score = ev.data as TeamScore;
        setTimeline((t) => [
          ...t,
          { kind: "score", id: uid(), data: ev.data as TeamScore },
        ]);
        break;
      case "error":
        setError(ev.message as string);
        setStatus("error");
        break;
      default:
        break;
    }
  }, [runExecution]);

  const start = useCallback(async () => {
    if (!connected || !injectiveAddress) {
      setError("请先在右上角连接 MetaMask 钱包，所有交易都需要你的真实签名上链。");
      setStatus("error");
      return;
    }

    setStatus("running");
    setError(null);
    setTimeline([]);
    collected.current = { transcript: [] };
    executionRef.current = null;

    try {
      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          focusTicker: focus || undefined,
          injectiveAddress,
          positionPrefs: {
            mode: positionMode,
            customNotionalUsd:
              positionMode === "custom" ? Number(customNotionalUsd) : undefined,
            customMaxLeverage:
              positionMode === "custom" ? Number(customMaxLeverage) : undefined,
          },
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`请求失败 (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload) continue;
          try {
            handleEvent(JSON.parse(payload));
          } catch {
            // ignore
          }
        }
      }

      // Wait for the MetaMask signing + broadcast to settle so the ledger
      // captures the real transaction hash.
      if (executionRef.current) {
        await executionRef.current;
      }

      setStatus((s) => (s === "error" ? s : "done"));

      const c = collected.current;
      if (c.proposal || c.verdict || c.transcript.length > 0) {
        saveDecision({
          id: uid(),
          ts: Date.now(),
          focusTicker: focus || undefined,
          proposal: c.proposal,
          verdict: c.verdict,
          trade: c.trade,
          score: c.score,
          transcript: c.transcript.length > 0 ? c.transcript : undefined,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus("error");
    }
  }, [
    focus,
    handleEvent,
    connected,
    injectiveAddress,
    positionMode,
    customNotionalUsd,
    customMaxLeverage,
  ]);

  const running = status === "running";

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      {/* Control panel */}
      <div className="glass h-fit rounded-2xl p-5 lg:sticky lg:top-20">
        <div className="text-xs font-semibold uppercase tracking-[0.25em] text-haze">
          会议设置
        </div>
        <label className="mt-4 block text-sm font-semibold text-ink-soft">
          关注标的（可选）
        </label>
        <select
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          disabled={running}
          className="mt-2 w-full rounded-xl border border-line bg-white/70 px-3 py-2 text-sm text-ink outline-none transition focus:border-[var(--color-brand)]"
        >
          <option value="">由 AI 自主选择</option>
          {markets.map((m) => {
            const tradable = m.spreadBps <= 50;
            return (
              <option key={m.marketId} value={m.ticker}>
                {m.ticker}
                {tradable
                  ? ` · ${m.spreadBps.toFixed(1)}bps`
                  : " · 流动性不足(易被否决)"}
              </option>
            );
          })}
        </select>

        <div className="mt-5 rounded-xl border border-line bg-white/40 p-3 text-xs">
          <div className="font-semibold uppercase tracking-[0.2em] text-haze">
            账户与上限
          </div>
          <div className="mt-2 space-y-1.5 text-ink-soft">
            <div className="flex justify-between gap-2">
              <span>可用资产</span>
              <span className="font-semibold text-ink">
                {!connected
                  ? "—"
                  : portfolioLoading
                    ? "读取中…"
                    : usd(treasuryUsd ?? 0)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>单笔名义上限</span>
              <span className="font-semibold text-ink">
                {connected ? usd(resolvedPrefs.walletCapUsd) : "—"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>本轮期望名义</span>
              <span className="font-semibold text-[var(--color-brand)]">
                {connected ? usd(resolvedPrefs.targetNotionalUsd) : "—"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>预计保证金</span>
              <span className="font-semibold text-ink">
                {connected ? usd(estimatedMarginUsd) : "—"}
              </span>
            </div>
          </div>
          {connected && (treasuryUsd ?? 0) <= 0 && (
            <p className="mt-2 text-[var(--color-risk)]">
              余额为零或未读到，请先到 faucet 领取测试币。
            </p>
          )}
        </div>

        <label className="mt-4 block text-sm font-semibold text-ink-soft">
          仓位模式
        </label>
        <select
          value={positionMode}
          onChange={(e) => setPositionMode(e.target.value as PositionMode)}
          disabled={running}
          className="mt-2 w-full rounded-xl border border-line bg-white/70 px-3 py-2 text-sm text-ink outline-none transition focus:border-[var(--color-brand)]"
        >
          {(Object.keys(POSITION_MODE_LABELS) as PositionMode[]).map((mode) => (
            <option key={mode} value={mode}>
              {POSITION_MODE_LABELS[mode]}
            </option>
          ))}
        </select>

        {positionMode === "custom" && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-haze">名义本金 (USD)</label>
              <input
                type="number"
                min={MIN_NOTIONAL_USD}
                max={resolvedPrefs.walletCapUsd}
                step="1"
                value={customNotionalUsd}
                onChange={(e) => setCustomNotionalUsd(e.target.value)}
                disabled={running}
                className="mt-1 w-full rounded-xl border border-line bg-white/70 px-3 py-2 text-sm text-ink outline-none transition focus:border-[var(--color-brand)]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-haze">最大杠杆</label>
              <input
                type="number"
                min={1}
                max={MAX_LEVERAGE}
                step="1"
                value={customMaxLeverage}
                onChange={(e) => setCustomMaxLeverage(e.target.value)}
                disabled={running}
                className="mt-1 w-full rounded-xl border border-line bg-white/70 px-3 py-2 text-sm text-ink outline-none transition focus:border-[var(--color-brand)]"
              />
            </div>
          </div>
        )}

        <button
          onClick={start}
          disabled={running || !connected}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--color-brand)] to-[var(--color-brand-2)] px-4 py-3 font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:shadow-indigo-500/40 disabled:opacity-60"
        >
          {running ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> 会议进行中…
            </>
          ) : (
            <>
              <Play className="h-4 w-4" /> 召开决策会议
            </>
          )}
        </button>

        {!connected && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-white/40 p-3 text-xs text-ink-soft">
            <Wallet className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-brand)]" />
            <span>
              请先在右上角连接 MetaMask。风控通过后，下单将由你的钱包真实签名并在
              Injective 测试网上链——没有模拟成交。
            </span>
          </div>
        )}

        <div className="mt-5 space-y-2">
          {Object.values(AGENTS).map((a) => (
            <div key={a.role} className="flex items-center gap-2 text-sm">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: a.accent }}
              />
              <span className="font-semibold text-ink">{a.name}</span>
              <span className="text-haze">· {a.title}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Timeline */}
      <div className="min-h-[60vh]">
        {timeline.length === 0 && !error && (
          <div className="glass flex h-full min-h-[60vh] flex-col items-center justify-center rounded-2xl p-10 text-center">
            <Sparkles className="h-10 w-10 text-[var(--color-brand)]" />
            <p className="mt-4 max-w-sm text-ink-soft">
              点击「召开决策会议」，观看五个 AI Agent
              实时辩论、风控否决，并在 Injective 测试网真实执行。
            </p>
          </div>
        )}

        {error && (
          <div className="glass mb-4 flex items-start gap-3 rounded-2xl border-l-4 border-[var(--color-risk)] p-5 text-sm text-ink">
            <ShieldAlert className="mt-0.5 h-5 w-5 text-[var(--color-risk)]" />
            <div>
              <div className="font-semibold text-[var(--color-risk)]">
                会议中断
              </div>
              <div className="mt-1 text-ink-soft">{error}</div>
            </div>
          </div>
        )}

        <div className="space-y-4">
          <AnimatePresence initial={false}>
            {timeline.map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                {item.kind === "bubble" && <Bubble item={item} />}
                {item.kind === "proposal" && <ProposalCard data={item.data} />}
                {item.kind === "verdict" && <VerdictCard data={item.data} />}
                {item.kind === "trade" && <TradeCard data={item.data} />}
                {item.kind === "score" && <ScoreCard data={item.data} />}
              </motion.div>
            ))}
          </AnimatePresence>
          <div ref={bottomRef} />
        </div>
      </div>
    </div>
  );
}

function Bubble({
  item,
}: {
  item: Extract<TimelineItem, { kind: "bubble" }>;
}) {
  const agent = AGENTS[item.role];
  return (
    <div className="glass rounded-2xl p-4" style={{ borderLeft: `3px solid ${agent.accent}` }}>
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
          <span className="ml-2 text-xs font-semibold uppercase tracking-wider" style={{ color: agent.accent }}>
            {agent.title}
          </span>
        </div>
      </div>
      <p
        className={`mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-ink-soft ${
          !item.done ? "caret" : ""
        }`}
      >
        {stripJson(item.content)}
      </p>
    </div>
  );
}

function stripJson(text: string): string {
  return text.replace(/```json[\s\S]*?```/gi, "").replace(/```[\s\S]*?```/g, "").trim();
}

function ProposalCard({ data }: { data: TradeProposal }) {
  const long = data.direction === "long";
  return (
    <div className="glass rounded-2xl p-5" style={{ borderLeft: "3px solid var(--color-strategist)" }}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-strategist)]">
          交易提案
        </span>
        <span className="text-xs text-haze">置信度 {num((data.confidence ?? 0) * 100, 0)}%</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className="font-display text-xl font-bold text-ink">{data.ticker}</span>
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
        <Field label="名义本金" value={usd(data.notionalUsd)} />
        <Field label="杠杆" value={`${data.leverage}x`} />
        <Field label="论点" value={data.thesis} wide />
      </div>
    </div>
  );
}

function VerdictCard({ data }: { data: RiskVerdict }) {
  const approve = data.decision === "APPROVE";
  return (
    <div
      className="glass rounded-2xl p-5"
      style={{
        borderLeft: `3px solid ${approve ? "var(--color-auditor)" : "var(--color-risk)"}`,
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
          <span className="font-semibold text-ink">{usd(data.adjustedNotionalUsd)}</span>
        </div>
      )}
    </div>
  );
}

function TradeCard({ data }: { data: TradeOutcome }) {
  return (
    <div className="glass rounded-2xl p-5" style={{ borderLeft: "3px solid var(--color-trader)" }}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-trader)]">
          链上执行
        </span>
        {data.pending ? (
          <span className="inline-flex items-center gap-1.5 rounded bg-indigo-500/10 px-2 py-0.5 text-xs font-semibold text-[var(--color-trader)]">
            <Loader2 className="h-3 w-3 animate-spin" /> MetaMask 签名中
          </span>
        ) : data.txHash ? (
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
        <Field label="标的" value={data.ticker} />
        <Field
          label="方向"
          value={data.direction === "long" ? "做多" : "做空"}
        />
        <Field label="数量" value={num(data.quantity, 4)} />
        <Field label="价格" value={num(data.price, data.price > 100 ? 2 : 4)} />
      </div>
      {data.pending && (
        <p className="mt-3 text-sm text-ink-soft">
          请在 MetaMask 弹窗中签名以授权这笔保证金充值与市价单…
        </p>
      )}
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

function ScoreCard({ data }: { data: TeamScore }) {
  const rows: [string, number][] = [
    ["研究", data.research],
    ["策略", data.strategy],
    ["风控", data.risk],
    ["执行", data.execution],
  ];
  return (
    <div className="glass rounded-2xl p-5" style={{ borderLeft: "3px solid var(--color-auditor)" }}>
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
              <span className="font-display font-bold text-ink">{value ?? 0}</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[var(--color-brand)] to-[var(--color-auditor)]"
                style={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-ink-soft">{data.summary}</p>
    </div>
  );
}

function Field({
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
