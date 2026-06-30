import { AGENTS } from "@/lib/agents/roles";
import {
  MAX_LEVERAGE,
  MAX_SPREAD_BPS,
  MIN_NOTIONAL_USD,
  notionalCap,
} from "@/lib/agents/limits";
import {
  type PositionPreferences,
  positionPrefsPromptLine,
  resolvePositionPrefs,
} from "@/lib/agents/position-prefs";
import type {
  DebateEvent,
  RiskVerdict,
  TeamScore,
  TradeProposal,
} from "@/lib/agents/types";
import { parseJsonFromText, streamChat } from "@/lib/llm/client";
import type { ChatMessage } from "@/lib/llm/client";
import { injectiveConfig } from "@/lib/config";
import type { MarketSnapshot } from "@/lib/injective/market";

export interface DebateInput {
  markets: MarketSnapshot[];
  treasuryUsd: number;
  focusTicker?: string;
  positionPrefs?: PositionPreferences;
}

function marketTable(markets: MarketSnapshot[]): string {
  return markets
    .map(
      (m) =>
        `- ${m.ticker} | marketId=${m.marketId} | 标记价≈${m.markPrice.toFixed(
          4,
        )} | 价差≈${m.spreadBps.toFixed(1)}bps | taker费率=${(
          m.takerFeeRate * 100
        ).toFixed(3)}% | 起始保证金率=${(m.initialMarginRatio * 100).toFixed(
          1,
        )}% | 最小名义=${m.minNotional.toFixed(2)} USD | 流动性分=${m.liquidityScore.toFixed(
          0,
        )}`,
    )
    .join("\n");
}

/** Deterministic hard risk gate. Always enforced, regardless of LLM leniency. */
function enforceHardRisk(
  proposal: TradeProposal,
  market: MarketSnapshot | undefined,
  treasuryUsd: number,
): { hardBlocked: boolean; reasons: string[]; cap: number } {
  const reasons: string[] = [];
  const cap = notionalCap(treasuryUsd);
  const minMarket = market?.minNotional ?? MIN_NOTIONAL_USD;

  if (proposal.leverage > MAX_LEVERAGE) {
    reasons.push(
      `杠杆 ${proposal.leverage}x 超过硬上限 ${MAX_LEVERAGE}x，触发强制否决。`,
    );
  }
  if (!market) {
    reasons.push("提案标的不在可交易市场列表中，无法执行。");
  } else {
    if (market.spreadBps > MAX_SPREAD_BPS) {
      reasons.push(
        `${market.ticker} 买卖价差 ${market.spreadBps.toFixed(
          1,
        )}bps 超过 ${MAX_SPREAD_BPS}bps，流动性不足，强制否决。`,
      );
    }
    if (proposal.notionalUsd < minMarket) {
      reasons.push(
        `名义本金 ${proposal.notionalUsd.toFixed(2)} USD 低于该市场最小要求 ${minMarket.toFixed(2)} USD。`,
      );
    }
  }

  const marginRequired = proposal.notionalUsd / Math.max(1, proposal.leverage);
  if (treasuryUsd > 0 && marginRequired > treasuryUsd + 0.001) {
    reasons.push(
      `所需保证金约 ${marginRequired.toFixed(2)} USD，超过可用资产 ${treasuryUsd.toFixed(2)} USD。`,
    );
  }

  return { hardBlocked: reasons.length > 0, reasons, cap };
}

async function* streamAgent(
  role: keyof typeof AGENTS,
  userPrompt: string,
): AsyncGenerator<DebateEvent, string, unknown> {
  const profile = AGENTS[role];
  const messages: ChatMessage[] = [
    { role: "system", content: profile.systemPrompt },
    { role: "user", content: userPrompt },
  ];

  yield { type: "phase", phase: role, role: profile.role, label: profile.title };

  let full = "";
  for await (const delta of streamChat({ messages, temperature: 0.6 })) {
    full += delta;
    yield { type: "token", role: profile.role, delta };
  }
  yield { type: "message", role: profile.role, content: full };
  return full;
}

export async function* runDebate(
  input: DebateInput,
): AsyncGenerator<DebateEvent, void, unknown> {
  const { markets, treasuryUsd, focusTicker, positionPrefs } = input;

  if (markets.length === 0) {
    yield { type: "error", message: "暂时无法获取市场数据，请稍后再试。" };
    return;
  }

  const table = marketTable(markets);
  const networkLabel = injectiveConfig.isTestnet ? "测试网" : "主网";
  const focusLine = focusTicker
    ? `\n投资人本轮重点关注：${focusTicker}。`
    : "";
  const treasuryLine =
    treasuryUsd > 0
      ? `当前基金可用资产约 ${treasuryUsd.toFixed(2)} USD（含 INJ 与 USDC）。单笔名义可低至 ${MIN_NOTIONAL_USD} USD。`
      : `基金账户余额未读到或为零，按最小名义 ${MIN_NOTIONAL_USD} USD 保守决策。`;
  const resolvedPrefs = resolvePositionPrefs(
    positionPrefs ?? { mode: "conservative" },
    treasuryUsd,
  );
  const prefsLine = positionPrefsPromptLine(resolvedPrefs);

  try {
    // 1) 研究员
    const research = yield* streamAgent(
      "researcher",
      `${treasuryLine}${prefsLine}${focusLine}\n以下是 Injective ${networkLabel}当前活跃永续市场快照：\n${table}\n\n请产出研究简报。`,
    );

    // 2) 策略师
    const strategyText = yield* streamAgent(
      "strategist",
      `${treasuryLine}${prefsLine}${focusLine}\n研究简报：\n${research}\n\n可交易市场：\n${table}\n\n请给出交易提案并附 JSON。名义本金应接近投资人期望（约 ${resolvedPrefs.targetNotionalUsd.toFixed(2)} USD），不得低于各市场「最小名义」，且不超过钱包单笔上限 ${resolvedPrefs.walletCapUsd.toFixed(2)} USD；杠杆不超过 ${resolvedPrefs.maxLeverageHint}x。`,
    );

    const proposal = parseJsonFromText<TradeProposal>(strategyText);
    if (!proposal || !proposal.marketId) {
      yield {
        type: "error",
        message: "策略师未能产出有效提案，本轮终止。",
      };
      return;
    }
    const market = markets.find((m) => m.marketId === proposal.marketId);
    proposal.ticker = market?.ticker ?? proposal.ticker;
    proposal.leverage = Math.max(
      1,
      Math.min(
        resolvedPrefs.maxLeverageHint,
        MAX_LEVERAGE,
        proposal.leverage || 1,
      ),
    );
    const minMarket = market?.minNotional ?? MIN_NOTIONAL_USD;
    const cap = notionalCap(treasuryUsd);
    const userTarget = Math.min(resolvedPrefs.targetNotionalUsd, cap);
    proposal.notionalUsd = Math.min(
      userTarget,
      Math.max(minMarket, proposal.notionalUsd || userTarget),
    );
    if (proposal.notionalUsd < userTarget - 0.001) {
      proposal.notionalUsd = userTarget;
    }
    yield { type: "proposal", data: proposal };

    // 3) 风控官（先跑硬约束，再让 LLM 给出审查意见）
    const hard = enforceHardRisk(proposal, market, treasuryUsd);
    const riskText = yield* streamAgent(
      "risk",
      `${treasuryLine}${prefsLine}\n策略师提案：${JSON.stringify(proposal)}\n该标的市场快照：${
        market ? JSON.stringify(market) : "未找到"
      }\n系统硬约束检查结果：${
        hard.hardBlocked ? `已触发强制否决 -> ${hard.reasons.join("；")}` : "未触发硬约束"
      }\n单笔名义上限：${hard.cap.toFixed(2)} USD。\n请审查并给出 JSON 决议。`,
    );

    const llmVerdict = parseJsonFromText<RiskVerdict>(riskText);
    let verdict: RiskVerdict;
    if (hard.hardBlocked) {
      verdict = {
        decision: "VETO",
        hardBlocked: true,
        reasons: [
          ...hard.reasons,
          ...(llmVerdict?.reasons ?? []),
        ],
      };
    } else {
      const approved = llmVerdict?.decision !== "VETO";
      const adjusted = Math.min(
        hard.cap,
        llmVerdict?.adjustedNotionalUsd ?? proposal.notionalUsd,
      );
      verdict = {
        decision: approved ? "APPROVE" : "VETO",
        hardBlocked: false,
        reasons: llmVerdict?.reasons ?? [
          approved ? "提案符合风控约束。" : "风控官否决该提案。",
        ],
        adjustedNotionalUsd: approved ? adjusted : undefined,
      };
    }
    yield { type: "verdict", data: verdict };

    // 4) 交易员（风控通过后，把订单交给用户的 MetaMask 钱包真实签名上链）
    if (verdict.decision === "APPROVE") {
      const finalNotional = verdict.adjustedNotionalUsd ?? proposal.notionalUsd;
      yield* streamAgent(
        "trader",
        `风控已通过。请确认执行：${proposal.direction === "long" ? "做多" : "做空"} ${
          proposal.ticker
        }，名义本金 ${finalNotional.toFixed(2)} USD，杠杆 ${proposal.leverage}x。`,
      );

      yield {
        type: "execute",
        data: {
          marketId: proposal.marketId,
          ticker: proposal.ticker,
          direction: proposal.direction,
          notionalUsd: finalNotional,
          leverage: proposal.leverage,
        },
      };
    }

    // 5) 审计员
    const auditText = yield* streamAgent(
      "auditor",
      `本轮决策回顾：\n研究：${research}\n提案：${JSON.stringify(
        proposal,
      )}\n风控决议：${JSON.stringify(verdict)}\n请复盘并打分（JSON）。`,
    );
    const score = parseJsonFromText<TeamScore>(auditText);
    if (score) yield { type: "score", data: score };

    yield { type: "done" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    yield { type: "error", message };
  }
}
