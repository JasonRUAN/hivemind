import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { fundConfig } from "@/lib/config";
import { fetchTreasury } from "@/lib/injective/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address") ?? undefined;
  try {
    const treasury = await fetchTreasury(address);
    const navPerShare =
      fundConfig.inceptionCapital > 0
        ? treasury.totalUsd / fundConfig.inceptionCapital
        : 1;
    return NextResponse.json({
      ...treasury,
      inceptionCapital: fundConfig.inceptionCapital,
      navPerShare,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        injectiveAddress: null,
        walletConfigured: false,
        balances: [],
        positions: [],
        totalUsd: 0,
        error: message,
      },
      { status: 502 },
    );
  }
}
