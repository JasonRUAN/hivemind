import { getDefaultSubaccountId } from "@injectivelabs/sdk-ts";
import { BigNumberInBase } from "@injectivelabs/utils";

import {
  bankApi,
  derivativesApi,
  portfolioApi,
  withRetry,
} from "@/lib/injective/client";
import { resolveTokenMeta, TOKEN_REGISTRY } from "@/lib/injective/tokens";

export interface TokenBalance {
  symbol: string;
  denom: string;
  amount: number;
  usdValue: number;
  location: "bank" | "subaccount";
}

export interface OpenPosition {
  ticker: string;
  marketId: string;
  direction: "long" | "short";
  quantity: number;
  entryPrice: number;
  markPrice: number;
  notionalUsd: number;
  unrealizedPnl: number;
}

export interface TreasurySnapshot {
  injectiveAddress: string | null;
  walletConfigured: boolean;
  balances: TokenBalance[];
  positions: OpenPosition[];
  totalUsd: number;
}

async function getInjUsdPrice(): Promise<number> {
  try {
    const api = await derivativesApi();
    const markets = await withRetry(() => api.fetchMarkets());
    const inj = markets.find((m) => m.ticker.startsWith("INJ/"));
    if (!inj) return 0;
    const ob = await withRetry(() => api.fetchOrderbookV2(inj.marketId));
    const decimals = inj.quoteToken?.decimals ?? 6;
    const bid = Number(ob.buys?.[0]?.price ?? 0);
    const ask = Number(ob.sells?.[0]?.price ?? 0);
    const chainMid = bid && ask ? (bid + ask) / 2 : bid || ask;
    return chainMid / 10 ** decimals;
  } catch {
    return 0;
  }
}

/**
 * Reads on-chain treasury for the connected wallet address. When no address is
 * provided (wallet not connected), returns an empty read-only snapshot.
 */
export async function fetchTreasury(
  injectiveAddress?: string | null,
): Promise<TreasurySnapshot> {
  if (!injectiveAddress) {
    return {
      injectiveAddress: null,
      walletConfigured: false,
      balances: [],
      positions: [],
      totalUsd: 0,
    };
  }

  const subaccountId = getDefaultSubaccountId(injectiveAddress);

  const injPrice = await getInjUsdPrice();
  TOKEN_REGISTRY.inj.usdPrice = injPrice;

  const [bank, portfolioClient, derivClient] = await Promise.all([
    bankApi(),
    portfolioApi(),
    derivativesApi(),
  ]);

  const [bankBalances, portfolio, positions] = await Promise.all([
    withRetry(() => bank.fetchBalances(injectiveAddress)),
    withRetry(() =>
      portfolioClient.fetchAccountPortfolioBalances(injectiveAddress),
    ),
    withRetry(() =>
      derivClient.fetchPositionsV2({ subaccountId }),
    ),
  ]);

  const balances: TokenBalance[] = [];

  for (const b of bankBalances.balances ?? []) {
    const m = resolveTokenMeta(b.denom);
    const amount = new BigNumberInBase(b.amount)
      .dividedBy(new BigNumberInBase(10).pow(m.decimals))
      .toNumber();
    if (amount <= 0) continue;
    balances.push({
      symbol: m.symbol,
      denom: b.denom,
      amount,
      usdValue: amount * m.usdPrice,
      location: "bank",
    });
  }

  for (const sub of portfolio.subaccountsList ?? []) {
    const m = resolveTokenMeta(sub.denom);
    const amount = new BigNumberInBase(sub.deposit?.totalBalance ?? 0)
      .dividedBy(new BigNumberInBase(10).pow(m.decimals))
      .toNumber();
    if (amount <= 0) continue;
    balances.push({
      symbol: m.symbol,
      denom: sub.denom,
      amount,
      usdValue: amount * m.usdPrice,
      location: "subaccount",
    });
  }

  const openPositions: OpenPosition[] = (positions.positions ?? []).map((p) => {
    const decimals = 6;
    const entryPrice = Number(p.entryPrice) / 10 ** decimals;
    const markPrice = Number(p.markPrice) / 10 ** decimals;
    const quantity = Number(p.quantity);
    const direction = p.direction === "long" ? "long" : "short";
    const notionalUsd = quantity * markPrice;
    const pnl =
      direction === "long"
        ? (markPrice - entryPrice) * quantity
        : (entryPrice - markPrice) * quantity;
    return {
      ticker: p.ticker ?? p.marketId,
      marketId: p.marketId,
      direction,
      quantity,
      entryPrice,
      markPrice,
      notionalUsd,
      unrealizedPnl: pnl,
    };
  });

  const totalUsd =
    balances.reduce((acc, b) => acc + b.usdValue, 0) +
    openPositions.reduce((acc, p) => acc + p.unrealizedPnl, 0);

  return {
    injectiveAddress,
    walletConfigured: true,
    balances,
    positions: openPositions,
    totalUsd,
  };
}
