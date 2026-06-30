import registryData from "@/lib/agents/registry.json";
import type { AgentIdentity, AgentRole } from "@/lib/agents/types";

interface RegistryFile {
  network: string;
  registry: string | null;
  registeredAt: string | null;
  agents: Partial<Record<AgentRole, AgentIdentity>>;
}

const data = registryData as RegistryFile;

/** Public registry explorer where any registered Hivemind agent is discoverable. */
export const AGENT_REGISTRY_HOME = "https://agents.injective.com/";

/**
 * Returns the on-chain ERC-8004 identity for a given agent role, if it has been
 * registered (see scripts/register-agents.sh). Returns null before registration.
 */
export function getAgentIdentity(role: AgentRole): AgentIdentity | null {
  return data.agents?.[role] ?? null;
}

/** Best available link to an agent's public identity page. */
export function agentIdentityUrl(identity: AgentIdentity): string {
  return identity.scanUrl || identity.registryUrl || AGENT_REGISTRY_HOME;
}

/** True once at least one agent has an on-chain identity registered. */
export function hasRegisteredIdentities(): boolean {
  return Object.keys(data.agents ?? {}).length > 0;
}
