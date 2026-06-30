import Link from "next/link";
import {
  ArrowUpRight,
  Boxes,
  CircleDollarSign,
  Radar,
  ShieldCheck,
} from "lucide-react";

import { AgentRoster } from "@/components/agent-roster";
import { MarketBoard } from "@/components/market-board";
import { TreasuryPanel } from "@/components/treasury-panel";
import { fundConfig, injectiveConfig, isLlmConfigured } from "@/lib/config";
import { fetchMarketsOverview, type MarketSnapshot } from "@/lib/injective/market";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage() {
  let markets: MarketSnapshot[] = [];
  let dataError: string | null = null;

  try {
    markets = await fetchMarketsOverview(8);
  } catch (err) {
    dataError = err instanceof Error ? err.message : String(err);
  }

  return (
    <div className="mx-auto max-w-7xl px-5 py-10">
      <section className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="glass scanline relative overflow-hidden rounded-3xl p-8">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-haze">
            <span className="live-dot inline-block h-2 w-2 rounded-full bg-[var(--color-brand)]" />
            {injectiveConfig.isTestnet ? "Injective Testnet" : "Injective Mainnet"}
            <span className="text-line">·</span>
            五角色自治协议
          </div>
          <h1 className="mt-5 font-display text-4xl font-extrabold leading-tight tracking-tight text-ink sm:text-5xl">
            组织级集体智能
            <br />
            <span className="bg-gradient-to-r from-[var(--color-brand)] to-[var(--color-brand-2)] bg-clip-text text-transparent">
              在链上管理基金
            </span>
          </h1>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-ink-soft">
            研究员、策略师、风控官、交易员、审计员——五个专精 AI Agent
            分工协作、相互质询、风控一票否决，决策全程上链可审计，并在 Injective
            永续市场真实执行。
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/war-room"
              className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--color-brand)] to-[var(--color-brand-2)] px-5 py-3 font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:shadow-indigo-500/40"
            >
              召开决策会议
              <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
            <Link
              href="/ledger"
              className="inline-flex items-center gap-2 rounded-xl border border-line px-5 py-3 font-semibold text-ink-soft transition hover:text-ink"
            >
              查看审计账本
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat icon={<Radar className="h-4 w-4" />} label="活跃市场" value={`${markets.length}`} />
            <Stat
              icon={<ShieldCheck className="h-4 w-4" />}
              label="风控否决权"
              value="一票"
            />
            <Stat
              icon={<Boxes className="h-4 w-4" />}
              label="协作角色"
              value="5 Agents"
            />
            <Stat
              icon={<CircleDollarSign className="h-4 w-4" />}
              label="智能引擎"
              value={isLlmConfigured() ? "在线" : "待配置"}
              tone={isLlmConfigured() ? "ok" : "warn"}
            />
          </div>
        </div>

        <TreasuryPanel inceptionCapital={fundConfig.inceptionCapital} />
      </section>

      <section className="mt-10">
        <SectionTitle
          eyebrow="The Team"
          title="五角色协作引擎"
          desc="每个 Agent 拥有独立人格 prompt 与工具权限，通过结构化辩论产出决策。"
        />
        <div className="mt-5">
          <AgentRoster />
        </div>
      </section>

      <section className="mt-10">
        <SectionTitle
          eyebrow="Live Markets"
          title="Injective 实时市场"
          desc="研究员 Agent 的数据来源——活跃永续合约的标记价、价差与流动性。"
        />
        {dataError ? (
          <div className="mt-5 glass rounded-2xl p-6 text-sm text-[var(--color-risk)]">
            行情数据获取失败：{dataError}
          </div>
        ) : (
          <div className="mt-5">
            <MarketBoard markets={markets} />
          </div>
        )}
      </section>

      <footer className="mt-14 border-t border-line pt-6 text-center text-xs text-haze">
        Hivemind · 多 Agent 协作链上对冲基金 · 数据来自 Injective{" "}
        {injectiveConfig.isTestnet ? "测试网" : "主网"} · 仅用于演示，非投资建议
      </footer>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: "ok" | "warn";
}) {
  return (
    <div className="rounded-2xl border border-line bg-white/40 p-3">
      <div className="flex items-center gap-1.5 text-haze">{icon}</div>
      <div
        className={`mt-2 font-display text-lg font-bold ${
          tone === "warn"
            ? "text-[var(--color-risk)]"
            : tone === "ok"
              ? "text-[var(--color-auditor)]"
              : "text-ink"
        }`}
      >
        {value}
      </div>
      <div className="text-xs text-haze">{label}</div>
    </div>
  );
}

function SectionTitle({
  eyebrow,
  title,
  desc,
}: {
  eyebrow: string;
  title: string;
  desc: string;
}) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--color-brand)]">
        {eyebrow}
      </div>
      <h2 className="mt-1 font-display text-2xl font-bold text-ink">{title}</h2>
      <p className="mt-1 text-sm text-ink-soft">{desc}</p>
    </div>
  );
}
