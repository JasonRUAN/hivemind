import {
  derivativeMarginToChainMarginToFixed,
  derivativePriceToChainPriceToFixed,
  derivativeQuantityToChainQuantityToFixed,
  getDefaultSubaccountId,
  getDerivativeMarketTensMultiplier,
} from "@injectivelabs/sdk-ts";
import { BigNumberInBase } from "@injectivelabs/utils";

import { MIN_NOTIONAL_USD } from "@/lib/agents/limits";
import { derivativesApi, withRetry } from "@/lib/injective/client";
import { defaultQuoteDenom } from "@/lib/injective/tokens";

export interface TradeRequest {
  marketId: string;
  direction: "long" | "short";
  notionalUsd: number;
  leverage?: number;
  slippagePct?: number;
  injectiveAddress: string;
}

export interface TradeSummary {
  ticker: string;
  direction: "long" | "short";
  quantity: number;
  price: number;
  notionalUsd: number;
  marginUsd: number;
  leverage: number;
}

/**
 * Everything the browser needs to build & sign a perpetual market order with
 * the user's MetaMask wallet. All chain-side math (orderbook reference price,
 * decimals, fixed-point conversion) is done server-side; the client only
 * assembles the messages and broadcasts the EIP-712 signed transaction.
 */
export interface PreparedTrade {
  marketId: string;
  subaccountId: string;
  feeRecipient: string;
  quoteDenom: string;
  quoteDecimals: number;
  orderType: number;
  chainPrice: string;
  chainQuantity: string;
  chainMargin: string;
  marginChainAmount: string;
  summary: TradeSummary;
}

/**
 * Computes the order parameters for a real perpetual market order on Injective.
 * Throws when the market has no usable quotes — there is no simulated fallback,
 * every trade must be executed on-chain by the connected wallet.
 */
export async function prepareTrade(req: TradeRequest): Promise<PreparedTrade> {
  const leverage = Math.max(1, req.leverage ?? 2);
  const slippagePct = req.slippagePct ?? 1;

  if (!req.injectiveAddress) {
    throw new Error("缺少钱包地址，请先连接 MetaMask。");
  }

  const api = await derivativesApi();
  const market = await withRetry(() => api.fetchMarket(req.marketId));
  const quoteDecimals = market.quoteToken?.decimals ?? 6;
  const quoteDenom =
    market.quoteDenom || defaultQuoteDenom();
  const ticker = market.ticker;

  const minNotional = new BigNumberInBase(market.minNotional ?? 0)
    .dividedBy(new BigNumberInBase(10).pow(quoteDecimals))
    .toNumber();
  const floor = Math.max(MIN_NOTIONAL_USD, minNotional);
  if (req.notionalUsd < floor) {
    throw new Error(
      `名义本金 ${req.notionalUsd.toFixed(2)} USD 低于市场最小要求 ${floor.toFixed(2)} USD。`,
    );
  }

  const ob = await withRetry(() => api.fetchOrderbookV2(req.marketId));
  const bestBid = Number(ob.buys?.[0]?.price ?? 0) / 10 ** quoteDecimals;
  const bestAsk = Number(ob.sells?.[0]?.price ?? 0) / 10 ** quoteDecimals;
  const mid = bestBid && bestAsk ? (bestBid + bestAsk) / 2 : bestBid || bestAsk;

  const isLong = req.direction === "long";
  const reference = isLong ? bestAsk || mid : bestBid || mid;
  const limitPrice = isLong
    ? reference * (1 + slippagePct / 100)
    : reference * (1 - slippagePct / 100);

  const quantity = mid > 0 ? req.notionalUsd / mid : 0;
  const marginUsd = req.notionalUsd / leverage;

  if (!(quantity > 0) || !(limitPrice > 0)) {
    throw new Error("该市场暂无有效报价（订单簿为空），无法计算下单价格。");
  }

  // Snap price/quantity to the market's allowable tick sizes. This is required
  // by the chain (off-tick orders are rejected) and also bounds the number of
  // decimals: without it a tiny quantity (e.g. ~$1 notional on a $1.8k market)
  // produces a 19-decimal value that, once the SDK scales it by 10^18 for the
  // cosmos Dec wire format, leaves a fractional digit — which the chain cannot
  // decode ("cannot unmarshal ... into a *big.Int").
  const { priceTensMultiplier, quantityTensMultiplier } =
    getDerivativeMarketTensMultiplier({
      quoteDecimals,
      minPriceTickSize: market.minPriceTickSize,
      minQuantityTickSize: market.minQuantityTickSize,
    });

  const chainPrice = derivativePriceToChainPriceToFixed({
    value: limitPrice,
    quoteDecimals,
    tensMultiplier: priceTensMultiplier,
  });
  const chainQuantity = derivativeQuantityToChainQuantityToFixed({
    value: quantity,
    tensMultiplier: quantityTensMultiplier,
  });
  const chainMargin = derivativeMarginToChainMarginToFixed({
    value: marginUsd,
    quoteDecimals,
    tensMultiplier: priceTensMultiplier,
  });

  // Tick-snapped, human-readable values derived from the chain-format strings,
  // so the deposit, summary and on-chain order all agree.
  const tickQuantity = Number(chainQuantity);
  const tickPrice = Number(chainPrice) / 10 ** quoteDecimals;
  if (!(tickQuantity > 0)) {
    throw new Error(
      `名义本金过小：按市场最小下单量 ${market.minQuantityTickSize} 取整后数量为 0，请提高名义本金。`,
    );
  }

  // Raw integer amount used by the MsgDeposit (margin in quote-token base units).
  const marginChainAmount = Math.floor(marginUsd * 10 ** quoteDecimals).toFixed(
    0,
  );

  return {
    marketId: req.marketId,
    subaccountId: getDefaultSubaccountId(req.injectiveAddress),
    feeRecipient: req.injectiveAddress,
    quoteDenom,
    quoteDecimals,
    orderType: isLong ? 1 : 2,
    chainPrice,
    chainQuantity,
    chainMargin,
    marginChainAmount,
    summary: {
      ticker,
      direction: req.direction,
      quantity: tickQuantity,
      price: tickPrice,
      notionalUsd: req.notionalUsd,
      marginUsd,
      leverage,
    },
  };
}
