import { NextResponse } from "next/server";

import { fetchMarketsOverview } from "@/lib/injective/market";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const markets = await fetchMarketsOverview(8);
    return NextResponse.json({ markets });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { markets: [], error: message },
      { status: 502 },
    );
  }
}
