export type AgentRole =
  | "researcher"
  | "strategist"
  | "risk"
  | "trader"
  | "auditor";

/** ERC-8004 agent identity type (as accepted by `@injective/agent-sdk`). */
export type AgentType =
  | "trading"
  | "liquidation"
  | "data"
  | "portfolio"
  | "other";

export interface AgentProfile {
  role: AgentRole;
  name: string;
  title: string;
  glyph: string;
  accent: string;
  blurb: string;
  systemPrompt: string;
  /** ERC-8004 identity type used when registering on Injective's agent registry. */
  agentType: AgentType;
}

/**
 * On-chain identity for an agent, produced by registering an ERC-8004 NFT via
 * `@injective/agent-sdk` (see scripts/register-agents.sh). Populated into
 * lib/agents/registry.json after a one-time registration run.
 */
export interface AgentIdentity {
  agentId: string;
  identityTuple?: string;
  cardUri?: string;
  scanUrl?: string;
  registryUrl?: string;
}

export interface TradeProposal {
  marketId: string;
  ticker: string;
  direction: "long" | "short";
  notionalUsd: number;
  leverage: number;
  thesis: string;
  confidence: number;
}

export interface RiskVerdict {
  decision: "APPROVE" | "VETO";
  hardBlocked: boolean;
  reasons: string[];
  adjustedNotionalUsd?: number;
}

/** Approved trade the trader agent hands off to the browser for signing. */
export interface ExecuteIntent {
  marketId: string;
  ticker: string;
  direction: "long" | "short";
  notionalUsd: number;
  leverage: number;
}

/** Result of a real on-chain order, produced client-side after MetaMask signs. */
export interface TradeOutcome {
  ok: boolean;
  pending?: boolean;
  txHash?: string;
  explorerUrl?: string;
  error?: string;
  ticker: string;
  direction: "long" | "short";
  quantity: number;
  price: number;
  notionalUsd: number;
  marginUsd: number;
  leverage: number;
}

export interface TeamScore {
  research: number;
  strategy: number;
  risk: number;
  execution: number;
  summary: string;
}

export type DebateEvent =
  | { type: "phase"; phase: string; role: AgentRole; label: string }
  | { type: "token"; role: AgentRole; delta: string }
  | { type: "message"; role: AgentRole; content: string }
  | { type: "proposal"; data: TradeProposal }
  | { type: "verdict"; data: RiskVerdict }
  | { type: "execute"; data: ExecuteIntent }
  | { type: "score"; data: TeamScore }
  | { type: "done" }
  | { type: "error"; message: string };
