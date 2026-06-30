"use client";

import { motion } from "motion/react";
import { BadgeCheck, Fingerprint } from "lucide-react";

import { AGENT_LIST } from "@/lib/agents/roles";
import { agentIdentityUrl, getAgentIdentity } from "@/lib/agents/registry";
import type { AgentRole } from "@/lib/agents/types";

export function AgentRoster() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {AGENT_LIST.map((agent, i) => (
        <motion.div
          key={agent.role}
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.07, duration: 0.4 }}
          className="glass group relative overflow-hidden rounded-2xl p-5"
          style={{ borderTop: `2px solid ${agent.accent}` }}
        >
          <div
            className="absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-15 blur-2xl transition group-hover:opacity-30"
            style={{ background: agent.accent }}
          />
          <div className="flex items-center gap-3">
            <span
              className="grid h-11 w-11 place-items-center rounded-xl font-display text-sm font-bold text-white"
              style={{ background: agent.accent }}
            >
              {agent.glyph}
            </span>
            <div>
              <div className="font-display text-base font-bold text-ink">
                {agent.name}
              </div>
              <div
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: agent.accent }}
              >
                {agent.title}
              </div>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">
            {agent.blurb}
          </p>
          <IdentityBadge role={agent.role} accent={agent.accent} />
        </motion.div>
      ))}
    </div>
  );
}

/**
 * Surfaces the agent's ERC-8004 on-chain identity (registered via
 * `@injective/agent-sdk`). Links to the public registry / 8004scan when present;
 * otherwise shows a muted "identity pending" hint so the feature is discoverable.
 */
function IdentityBadge({ role, accent }: { role: AgentRole; accent: string }) {
  const identity = getAgentIdentity(role);

  if (!identity) {
    return (
      <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-dashed border-line px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-haze">
        <Fingerprint className="h-3 w-3" />
        链上身份待注册
      </div>
    );
  }

  return (
    <a
      href={agentIdentityUrl(identity)}
      target="_blank"
      rel="noreferrer"
      className="mt-4 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition hover:opacity-80"
      style={{ borderColor: `${accent}55`, color: accent }}
      title={identity.identityTuple}
    >
      <BadgeCheck className="h-3 w-3" />
      ERC-8004 #{identity.agentId}
    </a>
  );
}
