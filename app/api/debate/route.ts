import type { NextRequest } from "next/server";

import { runDebate } from "@/lib/agents/orchestrator";
import type { PositionPreferences } from "@/lib/agents/position-prefs";
import {
  resolvePositionPrefs,
  walletNotionalCap,
} from "@/lib/agents/position-prefs";
import { fundConfig, isLlmConfigured } from "@/lib/config";
import { fetchMarketsOverview } from "@/lib/injective/market";
import { fetchTreasury } from "@/lib/injective/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const focusTicker: string | undefined = body?.focusTicker;
  const injectiveAddress: string | undefined = body?.injectiveAddress;
  const positionPrefs: PositionPreferences | undefined = body?.positionPrefs;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
        );
      };

      try {
        if (!isLlmConfigured()) {
          send({
            type: "error",
            message:
              "LLM 未配置：请在 .env.local 设置 LLM_API_KEY 后重试（支持 DeepSeek 等 OpenAI 兼容接口）。",
          });
          return;
        }

        const [markets, treasury] = await Promise.all([
          fetchMarketsOverview(8),
          fetchTreasury(injectiveAddress).catch(() => null),
        ]);

        const treasuryUsd = treasury?.totalUsd ?? 0;

        send({
          type: "meta",
          marketsCount: markets.length,
          treasuryUsd,
          walletCapUsd: walletNotionalCap(treasuryUsd),
          positionPrefs: resolvePositionPrefs(
            positionPrefs ?? { mode: "conservative" },
            treasuryUsd,
          ),
        });

        // Use the wallet's real on-chain NAV when connected — do not fall back
        // to FUND_INCEPTION_CAPITAL (would let a 10 USDC wallet open $50k trades).
        const effectiveTreasury = injectiveAddress
          ? treasuryUsd
          : treasuryUsd || fundConfig.inceptionCapital;

        for await (const ev of runDebate({
          markets,
          treasuryUsd: effectiveTreasury,
          focusTicker,
          positionPrefs,
        })) {
          send(ev);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
