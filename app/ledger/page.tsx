import { LedgerView } from "@/components/ledger-view";

export const metadata = {
  title: "审计账本 · Hivemind",
};

export default function LedgerPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--color-brand)]">
        Audit Ledger
      </div>
      <h1 className="mt-1 font-display text-3xl font-bold text-ink">审计账本</h1>
      <p className="mt-1 max-w-2xl text-sm text-ink-soft">
        团队每一轮决策的可审计记录：提案、风控裁决、链上交易凭证与复盘评分，配合钱包实时持仓与净值。
      </p>
      <div className="mt-6">
        <LedgerView />
      </div>
    </div>
  );
}
