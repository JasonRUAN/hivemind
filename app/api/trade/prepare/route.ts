import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { MIN_NOTIONAL_USD } from "@/lib/agents/limits";
import { prepareTrade } from "@/lib/injective/trade";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { marketId, direction, notionalUsd, leverage, injectiveAddress } =
      body ?? {};

    if (!marketId || (direction !== "long" && direction !== "short")) {
      return NextResponse.json(
        { ok: false, error: "参数无效：需要 marketId 与 direction(long|short)。" },
        { status: 400 },
      );
    }
    if (!injectiveAddress) {
      return NextResponse.json(
        { ok: false, error: "请先连接 MetaMask 钱包。" },
        { status: 400 },
      );
    }

    const prepared = await prepareTrade({
      marketId,
      direction,
      notionalUsd: Number(notionalUsd) || MIN_NOTIONAL_USD,
      leverage: Number(leverage) || 1,
      injectiveAddress,
    });

    return NextResponse.json({ ok: true, prepared });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
