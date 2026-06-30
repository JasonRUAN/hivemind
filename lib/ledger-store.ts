import type {
  AgentRole,
  RiskVerdict,
  TeamScore,
  TradeOutcome,
  TradeProposal,
} from "@/lib/agents/types";

/** A single agent's complete utterance in one debate round, in speaking order. */
export interface DebateTurn {
  role: AgentRole;
  content: string;
}

export interface StoredDecision {
  id: string;
  ts: number;
  focusTicker?: string;
  proposal?: TradeProposal;
  verdict?: RiskVerdict;
  trade?: TradeOutcome;
  score?: TeamScore;
  /** Full 5-agent debate transcript so the round can be replayed later. */
  transcript?: DebateTurn[];
  /** Bumped when the stored shape changes, to allow safe migrations. */
  schemaVersion?: number;
}

export const LEDGER_SCHEMA_VERSION = 1;

const KEY = "hivemind:decisions";

export function loadDecisions(): StoredDecision[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as StoredDecision[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveDecision(rec: StoredDecision): StoredDecision[] {
  if (typeof window === "undefined") return [];
  const record: StoredDecision = {
    ...rec,
    schemaVersion: rec.schemaVersion ?? LEDGER_SCHEMA_VERSION,
  };
  const list = [record, ...loadDecisions()].slice(0, 50);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // localStorage quota exceeded — drop the heavy transcripts of older
    // records (keep their summaries) and retry once so the newest round
    // still persists with its full debate.
    const trimmed = list.map((d, i) =>
      i === 0 ? d : { ...d, transcript: undefined },
    );
    try {
      window.localStorage.setItem(KEY, JSON.stringify(trimmed));
      return trimmed;
    } catch {
      return loadDecisions();
    }
  }
  return list;
}

export function clearDecisions(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}
