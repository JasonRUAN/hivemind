import { DebateRoom } from "@/components/debate-room";

export const metadata = {
  title: "决策战情室 · Hivemind",
};

export default function WarRoomPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--color-brand)]">
        War Room
      </div>
      <h1 className="mt-1 font-display text-3xl font-bold text-ink">
        决策战情室
      </h1>
      <p className="mt-1 max-w-2xl text-sm text-ink-soft">
        召开一次基金决策会议：研究员产出简报、策略师提案、风控官审查与否决、交易员真实执行、审计员复盘打分——全程实时流式呈现。
      </p>
      <div className="mt-6">
        <DebateRoom />
      </div>
    </div>
  );
}
