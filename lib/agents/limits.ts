import { riskConfig } from "@/lib/config";

/**
 * Risk limits. Values come from riskConfig (env-overridable in .env.local):
 *   RISK_MIN_NOTIONAL_USD, RISK_MAX_NOTIONAL_USD, RISK_MAX_LEVERAGE,
 *   RISK_MAX_SPREAD_BPS, RISK_TREASURY_MARGIN_FRACTION,
 *   RISK_TREASURY_NOTIONAL_FRACTION
 */

/** Smallest allowed notional (USD/USDC) — matches Injective mainnet min perp size. */
export const MIN_NOTIONAL_USD = riskConfig.minNotionalUsd;

export const MAX_NOTIONAL_USD = riskConfig.maxNotionalUsd;
export const MAX_LEVERAGE = riskConfig.maxLeverage;
export const MAX_SPREAD_BPS = riskConfig.maxSpreadBps;

/** Max fraction of treasury usable as margin for a single trade. */
export const TREASURY_MARGIN_FRACTION = riskConfig.treasuryMarginFraction;

/**
 * Per-trade notional cap from wallet size. Small accounts can open 1 USDC
 * positions; larger accounts scale up to MAX_NOTIONAL_USD.
 */
export function notionalCap(treasuryUsd: number): number {
  if (treasuryUsd <= 0) return MAX_NOTIONAL_USD;
  const marginBudget = treasuryUsd * TREASURY_MARGIN_FRACTION;
  const relative = Math.max(
    MIN_NOTIONAL_USD,
    marginBudget * riskConfig.treasuryNotionalFraction,
  );
  return Math.min(MAX_NOTIONAL_USD, relative);
}
