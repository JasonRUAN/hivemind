/**
 * Registers the five Hivemind agents as on-chain ERC-8004 identities on
 * Injective, using the official `@injective/agent-sdk`.
 *
 * Do NOT run this directly — run `pnpm gen:agents`, which first clones and
 * builds the (not-yet-published) official SDK into `.tooling/` and then invokes
 * this script. See scripts/register-agents.sh.
 *
 * Required env (read from .env.local, with INJECTIVE_* mapped to the SDK's INJ_*):
 *   INJECTIVE_PRIVATE_KEY  registrant key (needs a little testnet INJ for gas)
 *   PINATA_JWT             IPFS upload for the agent cards (app.pinata.cloud)
 *   INJECTIVE_NETWORK      testnet | mainnet            (default: testnet)
 *   APP_PUBLIC_URL         public URL advertised in each agent card
 *   BUILDER_CODE           on-chain builder identifier  (default: hivemind)
 *
 * Output: writes the resulting identities to lib/agents/registry.json.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvLocal() {
  const file = resolve(root, ".env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const [, key, raw] = m;
    if (process.env[key] === undefined) {
      process.env[key] = raw.replace(/^["']|["']$/g, "");
    }
  }
}
loadEnvLocal();

const privateKey =
  process.env.INJECTIVE_PRIVATE_KEY || process.env.INJ_PRIVATE_KEY;
if (!privateKey) {
  console.error("✗ 缺少 INJECTIVE_PRIVATE_KEY（请在 .env.local 中配置）。");
  process.exit(1);
}
// Map Hivemind's env names onto the names @injective/agent-sdk expects.
process.env.INJ_PRIVATE_KEY = privateKey;
process.env.INJ_NETWORK = process.env.INJECTIVE_NETWORK || "testnet";

if (!process.env.PINATA_JWT) {
  console.error(
    "✗ 缺少 PINATA_JWT：注册需要把 Agent Card 上传到 IPFS。\n  在 https://app.pinata.cloud/developers/api-keys 申请后填入 .env.local。",
  );
  process.exit(1);
}

const sdkDist = resolve(
  root,
  ".tooling/injective-agent-sdk/packages/sdk/dist/index.js",
);
if (!existsSync(sdkDist)) {
  console.error(
    "✗ 未找到官方 SDK 构建产物：\n  " +
      sdkDist +
      "\n  请改用 `pnpm gen:agents`（会自动 clone + build 官方 SDK）。",
  );
  process.exit(1);
}

const { createAgentClientFromEnv } = await import(pathToFileURL(sdkDist).href);

const appUrl = process.env.APP_PUBLIC_URL || "http://localhost:3000";
const builderCode = process.env.BUILDER_CODE || "hivemind";

/** Registration manifest — kept in sync with lib/agents/roles.ts. */
const AGENTS = [
  {
    role: "researcher",
    name: "Atlas",
    type: "data",
    description:
      "Hivemind 研究员：抓取 Injective 永续市场行情、资金费率与流动性，产出研究简报。",
  },
  {
    role: "strategist",
    name: "Vega",
    type: "portfolio",
    description:
      "Hivemind 策略师：将研究转化为可执行的永续交易提案（标的、方向、仓位、杠杆）。",
  },
  {
    role: "risk",
    name: "Cerberus",
    type: "other",
    description:
      "Hivemind 风控官：拥有一票否决权，强制审查杠杆、名义上限、价差与流动性。",
  },
  {
    role: "trader",
    name: "Mercury",
    type: "trading",
    description:
      "Hivemind 交易员：风控通过后在 Injective 永续市场以市价单真实执行交易。",
  },
  {
    role: "auditor",
    name: "Themis",
    type: "other",
    description:
      "Hivemind 审计员：事后归因、记录上链交易并为团队本轮表现打分。",
  },
];

const client = createAgentClientFromEnv();
console.log(`\n注册者地址: ${client.address} (${client.injAddress})`);
console.log(`网络: ${process.env.INJ_NETWORK} · builderCode: ${builderCode}\n`);

const out = {
  network: process.env.INJ_NETWORK,
  registry: client.config?.registry ?? null,
  registeredAt: new Date().toISOString(),
  agents: {},
};

for (const agent of AGENTS) {
  process.stdout.write(`→ 注册 ${agent.name} (${agent.role}) ... `);
  try {
    const res = await client.register({
      name: `Hivemind · ${agent.name}`,
      type: agent.type,
      builderCode,
      wallet: client.address,
      description: agent.description,
      services: [{ name: "web", endpoint: appUrl }],
      x402: false,
    });
    out.agents[agent.role] = {
      agentId: String(res.agentId),
      identityTuple: res.identityTuple,
      cardUri: res.cardUri,
      scanUrl: res.scanUrl,
      registryUrl: `https://agents.injective.com/agent/${res.agentId}`,
    };
    console.log(`#${res.agentId} ✓`);
  } catch (err) {
    console.log("✗");
    console.error("  注册失败：", err?.message ?? err);
    process.exit(1);
  }
}

const target = resolve(root, "lib/agents/registry.json");
writeFileSync(target, JSON.stringify(out, null, 2) + "\n");
console.log(`\n✓ 已写入 ${target}`);
console.log("  刷新指挥中心即可看到每个 Agent 的 ERC-8004 身份徽章。\n");
