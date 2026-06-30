/** Mainnet USDC — the sole quote / collateral token used by Hivemind. */
export const USDC_DENOM =
  "erc20:0xa00C59fF5a080D2b954d0c75e46E22a0c371235a";

export const USDC_ADDRESS = "0xa00C59fF5a080D2b954d0c75e46E22a0c371235a";

export interface TokenMeta {
  symbol: string;
  decimals: number;
  usdPrice: number;
}

const STABLE_USD_PRICE = 1;

/** Known denoms with correct decimals and USD mark for treasury NAV. */
export const TOKEN_REGISTRY: Record<string, TokenMeta> = {
  inj: { symbol: "INJ", decimals: 18, usdPrice: 0 },
  [USDC_DENOM]: { symbol: "USDC", decimals: 6, usdPrice: STABLE_USD_PRICE },
};

function matchesAddress(denom: string, address: string): boolean {
  return denom.toLowerCase().includes(address.toLowerCase());
}

/**
 * Resolves chain denom → display symbol, decimals, and USD price.
 * Mainnet USDC arrives as `erc20:0xa00C…`; without this it was treated as
 * an unknown 18-decimal token with $0 value, so treasury NAV stayed at 0.
 */
export function resolveTokenMeta(denom: string): TokenMeta {
  const known = TOKEN_REGISTRY[denom];
  if (known) return known;

  if (matchesAddress(denom, USDC_ADDRESS)) {
    return { symbol: "USDC", decimals: 6, usdPrice: STABLE_USD_PRICE };
  }

  return {
    symbol: denom.length > 12 ? `${denom.slice(0, 8)}…` : denom,
    decimals: 18,
    usdPrice: 0,
  };
}

/** Fallback quote denom when a market object omits it. Always USDC. */
export function defaultQuoteDenom(): string {
  return USDC_DENOM;
}
