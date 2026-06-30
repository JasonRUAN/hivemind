import {
  MAX_LEVERAGE,
  MAX_NOTIONAL_USD,
  MIN_NOTIONAL_USD,
  notionalCap,
} from "@/lib/agents/limits";

export type PositionMode = "conservative" | "standard" | "aggressive" | "custom";

export interface PositionPreferences {
  mode: PositionMode;
  customNotionalUsd?: number;
  customMaxLeverage?: number;
}

export interface ResolvedPositionPrefs {
  mode: PositionMode;
  targetNotionalUsd: number;
  maxLeverageHint: number;
  walletCapUsd: number;
}

export const POSITION_MODE_LABELS: Record<PositionMode, string> = {
  conservative: "保守（1–5U · 1x）",
  standard: "标准（钱包 10% · ≤3x）",
  aggressive: "积极（钱包 25% · ≤5x）",
  custom: "自定义",
};

/** Per-trade notional cap derived from wallet size (re-export for UI). */
export function walletNotionalCap(treasuryUsd: number): number {
  return notionalCap(treasuryUsd);
}

export function resolvePositionPrefs(
  prefs: PositionPreferences,
  treasuryUsd: number,
): ResolvedPositionPrefs {
  const walletCapUsd = notionalCap(treasuryUsd);

  let target: number;
  let maxLev: number;

  switch (prefs.mode) {
    case "conservative":
      target = Math.max(MIN_NOTIONAL_USD, Math.min(5, walletCapUsd));
      maxLev = 1;
      break;
    case "standard":
      target =
        treasuryUsd > 0
          ? Math.max(
              MIN_NOTIONAL_USD,
              Math.min(treasuryUsd * 0.1, walletCapUsd),
            )
          : Math.max(MIN_NOTIONAL_USD, Math.min(10, walletCapUsd));
      maxLev = 3;
      break;
    case "aggressive":
      target = walletCapUsd;
      maxLev = MAX_LEVERAGE;
      break;
    case "custom": {
      const raw = Number(prefs.customNotionalUsd);
      const notional = Number.isFinite(raw)
        ? raw
        : MIN_NOTIONAL_USD;
      target = Math.min(
        walletCapUsd,
        Math.max(MIN_NOTIONAL_USD, Math.min(notional, MAX_NOTIONAL_USD)),
      );
      const levRaw = Number(prefs.customMaxLeverage);
      maxLev = Number.isFinite(levRaw)
        ? Math.min(MAX_LEVERAGE, Math.max(1, levRaw))
        : 1;
      break;
    }
  }

  return {
    mode: prefs.mode,
    targetNotionalUsd: target,
    maxLeverageHint: maxLev,
    walletCapUsd,
  };
}

/** One-line hint for agent prompts. */
export function positionPrefsPromptLine(resolved: ResolvedPositionPrefs): string {
  const label = POSITION_MODE_LABELS[resolved.mode];
  return (
    `\n投资人仓位偏好：${label} — 期望名义本金约 ${resolved.targetNotionalUsd.toFixed(2)} USD，` +
    `杠杆不超过 ${resolved.maxLeverageHint}x（钱包单笔上限 ${resolved.walletCapUsd.toFixed(2)} USD）。`
  );
}
