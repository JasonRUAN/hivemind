import { Network } from "@injectivelabs/networks";
import { ChainId, EvmChainId } from "@injectivelabs/ts-types";

function optional(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : undefined;
}

/** Reads a positive number env var, falling back to `fallback` when unset/invalid. */
function numberEnv(name: string, fallback: number): number {
  const raw = optional(name);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const llmConfig = {
  baseUrl: optional("LLM_BASE_URL") ?? "https://api.deepseek.com/v1",
  apiKey: optional("LLM_API_KEY"),
  model: optional("LLM_MODEL") ?? "deepseek-chat",
} as const;

export function isLlmConfigured(): boolean {
  return Boolean(llmConfig.apiKey);
}

// Network selection is shared by both server (data queries) and client
// (MetaMask signing). The public variable lets the browser bundle read it too.
const networkName =
  optional("NEXT_PUBLIC_INJECTIVE_NETWORK") ??
  optional("INJECTIVE_NETWORK") ??
  "testnet";
const isMainnet = networkName === "mainnet";

export const injectiveConfig = {
  network: isMainnet ? Network.Mainnet : Network.Testnet,
  isTestnet: !isMainnet,
  // Cosmos chain id used when signing / broadcasting transactions.
  chainId: isMainnet ? ChainId.Mainnet : ChainId.Testnet,
  // Native Injective EVM chain id embedded in the EIP-712 (V2) domain.
  // MetaMask must be on this network to produce a valid Injective signature:
  //   mainnet  -> 1776 "Injective"
  //   testnet  -> 1439 "Injective Testnet"
  evmChainId: isMainnet ? EvmChainId.MainnetEvm : EvmChainId.TestnetEvm,
} as const;

export const fundConfig = {
  inceptionCapital: Number(optional("FUND_INCEPTION_CAPITAL") ?? "100000"),
} as const;

/**
 * Risk-gate parameters. All overridable from .env.local so you can tune how
 * strict the fund is without touching code. Defaults suit a cautious mainnet
 * setup with small (1 USDC) trades.
 */
export const riskConfig = {
  /** Smallest allowed notional in USD/USDC (Injective mainnet min ≈ 1). */
  minNotionalUsd: numberEnv("RISK_MIN_NOTIONAL_USD", 1),
  /** Hard upper bound on a single trade's notional. */
  maxNotionalUsd: numberEnv("RISK_MAX_NOTIONAL_USD", 3000),
  /** Max leverage the risk officer will approve. */
  maxLeverage: numberEnv("RISK_MAX_LEVERAGE", 5),
  /** Max bid/ask spread (basis points) before a market is rejected as illiquid. */
  maxSpreadBps: numberEnv("RISK_MAX_SPREAD_BPS", 50),
  /** Fraction of treasury usable as margin per trade (0–1). */
  treasuryMarginFraction: numberEnv("RISK_TREASURY_MARGIN_FRACTION", 1),
  /** Per-trade notional cap as a fraction of treasury (0–1). */
  treasuryNotionalFraction: numberEnv("RISK_TREASURY_NOTIONAL_FRACTION", 0.25),
} as const;

export const explorerBaseUrl = injectiveConfig.isTestnet
  ? "https://testnet.explorer.injective.network"
  : "https://explorer.injective.network";

export function explorerTxUrl(hash: string): string {
  return `${explorerBaseUrl}/transaction/${hash}`;
}

// Testnet faucet. There is no public faucet API (it is captcha-gated), so the
// UI opens this page in a new tab with the address ready to paste.
export const faucetUrl = "https://testnet.faucet.injective.network/";
