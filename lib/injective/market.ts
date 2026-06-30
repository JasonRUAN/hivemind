import { derivativePriceFromChainPrice } from "@injectivelabs/sdk-ts";
import { BigNumberInBase } from "@injectivelabs/utils";

import { derivativesApi, withRetry } from "@/lib/injective/client";

export interface MarketSnapshot {
  ticker: string;
  marketId: string;
  base: string;
  quoteDecimals: number;
  markPrice: number;
  bestBid: number;
  bestAsk: number;
  spreadBps: number;
  takerFeeRate: number;
  makerFeeRate: number;
  initialMarginRatio: number;
  maintenanceMarginRatio: number;
  minNotional: number;
  liquidityScore: number;
}

interface PerpMarketLike {
  ticker: string;
  marketId: string;
  marketStatus: string;
  isPerpetual?: boolean;
  quoteToken?: { decimals?: number } | null;
  takerFeeRate?: string | number;
  makerFeeRate?: string | number;
  initialMarginRatio?: string | number;
  maintenanceMarginRatio?: string | number;
  minNotional?: string | number;
}

function toNum(value: string | number | undefined, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Returns a curated overview of active perpetual markets on the configured
 * network, enriched with live orderbook-derived mark prices and spreads.
 */
export async function fetchMarketsOverview(
  limit = 8,
): Promise<MarketSnapshot[]> {
  const api = await derivativesApi();
  const markets = (
    (await withRetry(() => api.fetchMarkets())) as unknown as PerpMarketLike[]
  ).filter((m) => m.marketStatus === "active" && m.isPerpetual !== false);

  const marketIds = markets.map((m) => m.marketId);
  const orderbooks = await withRetry(() => api.fetchOrderbooksV2(marketIds));
  const obById = new Map(orderbooks.map((o) => [o.marketId, o.orderbook]));

  const snapshots: MarketSnapshot[] = markets.map((m) => {
    const quoteDecimals = m.quoteToken?.decimals ?? 6;
    const ob = obById.get(m.marketId);
    const topBuy = ob?.buys?.[0];
    const topSell = ob?.sells?.[0];

    const bestBid = topBuy
      ? toNum(
          derivativePriceFromChainPrice({
            value: topBuy.price,
            quoteDecimals,
          }).toFixed(),
        )
      : 0;
    const bestAsk = topSell
      ? toNum(
          derivativePriceFromChainPrice({
            value: topSell.price,
            quoteDecimals,
          }).toFixed(),
        )
      : 0;

    const twoSided = bestBid > 0 && bestAsk > 0;
    const markPrice = twoSided
      ? (bestBid + bestAsk) / 2
      : bestAsk || bestBid;
    // One-sided books are effectively untradeable at a fair price: flag them
    // as very wide so the risk officer will reject them.
    const spreadBps = twoSided
      ? ((bestAsk - bestBid) / markPrice) * 10_000
      : 9999;

    const minDepth = Math.min(
      ob?.buys?.length ?? 0,
      ob?.sells?.length ?? 0,
    );
    const topQty = Math.min(toNum(topBuy?.quantity), toNum(topSell?.quantity));
    const liquidityScore = twoSided ? minDepth * 12 + topQty : 0;

    return {
      ticker: m.ticker,
      marketId: m.marketId,
      base: m.ticker.split("/")[0] ?? m.ticker,
      quoteDecimals,
      markPrice,
      bestBid,
      bestAsk,
      spreadBps,
      takerFeeRate: toNum(m.takerFeeRate),
      makerFeeRate: toNum(m.makerFeeRate),
      initialMarginRatio: toNum(m.initialMarginRatio),
      maintenanceMarginRatio: toNum(m.maintenanceMarginRatio),
      minNotional: new BigNumberInBase(m.minNotional ?? 0)
        .dividedBy(new BigNumberInBase(10).pow(quoteDecimals))
        .toNumber(),
      liquidityScore,
    };
  });

  // Rank: tradable (two-sided) first, then tighter spread, then deeper book.
  return snapshots
    .sort((a, b) => {
      const at = a.liquidityScore > 0 ? 1 : 0;
      const bt = b.liquidityScore > 0 ? 1 : 0;
      if (at !== bt) return bt - at;
      if (Math.abs(a.spreadBps - b.spreadBps) > 1) return a.spreadBps - b.spreadBps;
      return b.liquidityScore - a.liquidityScore;
    })
    .slice(0, limit);
}

export async function fetchMarketById(
  marketId: string,
): Promise<MarketSnapshot | undefined> {
  const all = await fetchMarketsOverview(64);
  return all.find((m) => m.marketId === marketId);
}
