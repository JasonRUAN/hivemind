<div align="center">

# 🧠 Hivemind

**多 Agent 协作的链上自治对冲基金 · 基于 Injective 永续合约市场**

五类专精 AI Agent（**研究员 / 策略师 / 风控官 / 交易员 / 审计员**）像真实基金团队一样分工协作、
辩论制衡、风控一票否决，在 **Injective** 永续市场真实下单、全程链上可审计。

<br/>

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-149eca?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)
![Tailwind](https://img.shields.io/badge/Tailwind-v4-38bdf8?logo=tailwindcss)
![Injective](https://img.shields.io/badge/Injective-SDK--TS%201.20-0ee5b0)
![pnpm](https://img.shields.io/badge/pnpm-10-f69220?logo=pnpm)

[English](./README.md) · **简体中文**

</div>

> Injective 新星计划创意 02 的全栈实现。技术栈：Next.js 16 (App Router) · TypeScript · React 19 · Tailwind v4 · Motion · pnpm。

---

## ✨ 项目亮点

| | 特性 | 说明 |
|---|---|---|
| 🤝 | **协作智能** | 五个独立人格的 AI Agent 按「研究 → 提案 → 质询 → 否决/投票 → 执行 → 审计」结构化辩论。 |
| ⛓️ | **真实链上执行** | 交易通过风控后，用 `@injectivelabs/sdk-ts` 在 Injective 永续市场**真实下市价单**，返回真实 `txHash` 与浏览器链接。 |
| 🛡️ | **确定性硬风控** | 杠杆、单笔名义上限、流动性/价差由**代码而非 LLM** 强制执行，大模型无法绕过一票否决。 |
| 🔑 | **去信任设计** | 服务端**不持有任何下单私钥**，交易由浏览器里**你自己的 MetaMask** 签名。 |
| 📡 | **流式可视化** | 辩论通过 SSE 逐字推送到「决策战情室」，提案卡 / 否决徽章 / 链上凭证依次呈现。 |
| 🚀 | **端点自动容灾** | 公共 sentry 集群 503 时自动切换到 k8s 集群并带退避重试。 |
| 🪪 | **链上身份** | 每个 Agent 可注册为 [ERC-8004](https://eips.ethereum.org/EIPS/eip-8004) 身份 NFT，在 [agents.injective.com](https://agents.injective.com/) 可检索。 |

---

## 🏗️ 总体架构

Hivemind 是一个 Next.js 全栈应用，分为 **浏览器端（含钱包签名）**、**Next.js 服务端（编排 + 链上读取）** 和 **外部依赖（Injective 链 / LLM）** 三层。关键设计：**链上「读」在服务端，链上「写」在客户端**。

```mermaid
graph TB
    subgraph Browser["🌐 浏览器端 (Client)"]
        UI["指挥中心 / 战情室 / 审计账本<br/>(React 19 + Motion)"]
        WC["WalletProvider<br/>wallet-context.tsx"]
        WS["wallet/strategy.ts<br/>MetaMask 签名 + 广播"]
        MM["🦊 MetaMask<br/>(EIP-712 V2 签名)"]
        LS["localStorage<br/>决策账本"]
    end

    subgraph Server["⚙️ Next.js 服务端 (App Router / Node runtime)"]
        subgraph API["API Routes"]
            RD["/api/debate (SSE)"]
            RM["/api/market"]
            RP["/api/portfolio"]
            RT["/api/trade/prepare"]
        end
        ORC["agents/orchestrator.ts<br/>五角色辩论编排"]
        RISK["agents/limits.ts<br/>确定性硬风控"]
        INJR["injective/*<br/>client / market / portfolio / trade"]
        LLMC["llm/client.ts<br/>OpenAI 兼容流式"]
    end

    subgraph External["☁️ 外部依赖"]
        LLM["LLM 接口<br/>(DeepSeek / OpenAI 兼容)"]
        subgraph INJ["Injective 链"]
            IDX["Indexer gRPC<br/>(行情/订单簿/持仓)"]
            CHAIN["Chain gRPC<br/>(Bank/余额)"]
            EVM["Injective EVM JSON-RPC<br/>(签名网络)"]
        end
    end

    UI --> WC --> WS --> MM
    UI -->|"fetch SSE"| RD
    UI -->|"GET"| RM
    UI -->|"GET"| RP
    UI -->|"POST 预备订单"| RT
    UI --> LS

    RD --> ORC
    ORC --> RISK
    ORC --> LLMC
    ORC --> INJR
    RM --> INJR
    RP --> INJR
    RT --> INJR

    LLMC -->|"stream"| LLM
    INJR -->|"读 markets/positions/balance"| IDX
    INJR --> CHAIN
    MM -->|"broadcastV2 写交易"| EVM

    classDef inj fill:#0ee5b0,stroke:#047857,color:#062b22;
    classDef client fill:#dbeafe,stroke:#2563eb,color:#0b2447;
    classDef server fill:#ede9fe,stroke:#7c3aed,color:#2e1065;
    class INJ,IDX,CHAIN,EVM,WS inj;
    class UI,WC,MM,LS client;
    class ORC,RISK,INJR,LLMC server;
```

### 三个页面

| 路由 | 页面 | 职责 |
|---|---|---|
| `app/page.tsx` | **指挥中心** | 五角色花名册（含 ERC-8004 徽章）、实时永续市场看板、钱包连接 |
| `app/war-room/page.tsx` | **决策战情室** | SSE 流式辩论、提案卡/否决徽章、MetaMask 真实下单 |
| `app/ledger/page.tsx` | **审计账本** | 历史决策、当前持仓、团队评分（localStorage 持久化） |

---

## 🔌 Injective 技术栈（核心）

Hivemind 全面使用 Injective 官方 SDK 完成**链上读取**与**链上交易执行**两条链路。

```mermaid
graph LR
    subgraph App["Hivemind 应用层"]
        direction TB
        S["服务端读链路"]
        C["客户端写链路"]
    end

    subgraph SDK["@injectivelabs 官方 SDK 矩阵"]
        direction TB
        NET["@injectivelabs/networks<br/>getNetworkEndpoints / Network"]
        TYPES["@injectivelabs/ts-types<br/>ChainId / EvmChainId"]
        UTILS["@injectivelabs/utils<br/>BigNumberInBase"]
        SDKTS["@injectivelabs/sdk-ts<br/>gRPC API + Msg + 定点换算"]
        WCORE["@injectivelabs/wallet-core<br/>BaseWalletStrategy / MsgBroadcaster"]
        WEVM["@injectivelabs/wallet-evm<br/>EvmWalletStrategy (MetaMask)"]
    end

    subgraph Chain["Injective 区块链"]
        direction TB
        IND["Indexer gRPC<br/>Derivatives / Spot / Portfolio"]
        BNK["Chain gRPC<br/>Bank"]
        EVMRPC["Injective EVM JSON-RPC"]
    end

    S --> NET & SDKTS & UTILS & TYPES
    C --> WCORE & WEVM & SDKTS

    SDKTS -->|"IndexerGrpc*Api.fetch*"| IND
    SDKTS -->|"ChainGrpcBankApi"| BNK
    WCORE -->|"broadcastV2 (EIP-712 V2)"| EVMRPC

    classDef inj fill:#0ee5b0,stroke:#047857,color:#062b22;
    class NET,TYPES,UTILS,SDKTS,WCORE,WEVM,IND,BNK,EVMRPC inj;
```

### SDK 依赖清单

| 包 | 在本项目的用途 |
|---|---|
| `@injectivelabs/sdk-ts` | Indexer/Chain gRPC 客户端、`Msg*` 交易消息、链上定点数换算、子账户/地址派生 |
| `@injectivelabs/networks` | `getNetworkEndpoints`、`Network` 枚举（Testnet / TestnetK8s / Mainnet）选择与容灾 |
| `@injectivelabs/ts-types` | `ChainId`（Cosmos 链 ID）、`EvmChainId`（内嵌于 EIP-712 domain） |
| `@injectivelabs/utils` | `BigNumberInBase` 高精度金额换算（处理 6/18 位小数） |
| `@injectivelabs/wallet-core` | `BaseWalletStrategy`、`MsgBroadcaster`（`broadcastV2` 广播 EIP-712 V2 签名交易） |
| `@injectivelabs/wallet-evm` | `EvmWalletStrategy`，仅挂载 MetaMask handler |

### 双链 ID 设计（易错点）

Injective 既是 Cosmos 链又有原生 EVM，签名时两个链 ID 都要正确：

| 配置 | 测试网 | 主网 | 用途 |
|---|---|---|---|
| `chainId` (Cosmos) | `ChainId.Testnet` | `ChainId.Mainnet` | 交易签名/广播 |
| `evmChainId` (EVM) | `1439` | `1776` | 内嵌于 EIP-712 V2 domain，MetaMask 必须切到此网络才能产出有效签名 |

---

## 🤖 五个 Agent

| 角色 | 名称 | ERC-8004 type | 职责 |
|---|---|---|---|
| 🔵 研究员 | **Atlas** | `data` | 抓取行情/资金费率/流动性，产出研究简报 |
| 🟣 策略师 | **Vega** | `portfolio` | 转化为可执行交易提案（标的、方向、仓位） |
| 🔴 风控官 | **Cerberus** | `other` | 一票否决，审查杠杆/上限/价差/保证金 |
| 🟦 交易员 | **Mercury** | `trading` | 在 Injective 永续市场真实下市价单 |
| 🟢 审计员 | **Themis** | `other` | 事后归因、记录、团队打分 |

每个 Agent 拥有独立人格 `systemPrompt`（`lib/agents/roles.ts`）。策略师、风控官、审计员在 ```` ```json ```` 代码块中输出结构化数据，由 `parseJsonFromText` 解析。

---

## 🔄 决策战情室：五角色流式辩论（SSE）

系统主线流程，体现「研究 → 提案 → 风控否决/通过 → 执行 → 审计」的结构化协作。

```mermaid
sequenceDiagram
    autonumber
    participant U as 浏览器(战情室)
    participant API as /api/debate (SSE)
    participant ORC as orchestrator.runDebate
    participant INJ as Injective Indexer
    participant LLM as LLM 接口
    participant RG as 硬风控 limits.ts

    U->>API: POST {focusTicker, injectiveAddress}
    API->>API: isLlmConfigured() 校验
    par 并行拉取链上数据
        API->>INJ: fetchMarketsOverview(8)
        API->>INJ: fetchTreasury(address)
    end
    INJ-->>API: 市场快照 + 资产净值
    API-->>U: data: {type:"meta", treasuryUsd}

    API->>ORC: runDebate({markets, treasury, focus})

    Note over ORC,LLM: ① 研究员 Atlas
    ORC->>LLM: stream(研究简报 prompt)
    LLM-->>U: data: {type:"token"} … 逐字
    ORC-->>U: data: {type:"message"}

    Note over ORC,LLM: ② 策略师 Vega
    ORC->>LLM: stream(交易提案+JSON)
    ORC->>ORC: parseJson + 夹紧(杠杆/名义)
    ORC-->>U: data: {type:"proposal"}

    Note over ORC,RG: ③ 风控官 Cerberus（先硬约束）
    ORC->>RG: enforceHardRisk(proposal, market, treasury)
    RG-->>ORC: {hardBlocked, reasons, cap}
    ORC->>LLM: stream(审查意见+JSON决议)
    alt 硬约束触发 或 LLM 否决
        ORC-->>U: data: {type:"verdict", decision:"VETO"}
    else 通过
        ORC-->>U: data: {type:"verdict", decision:"APPROVE", adjustedNotional}
        Note over ORC,LLM: ④ 交易员 Mercury
        ORC->>LLM: stream(执行确认)
        ORC-->>U: data: {type:"execute", intent}
    end

    Note over ORC,LLM: ⑤ 审计员 Themis
    ORC->>LLM: stream(复盘+评分JSON)
    ORC-->>U: data: {type:"score"}
    ORC-->>U: data: {type:"done"}
    U->>U: saveDecision() 落本地账本
```

---

## 🛡️ 风控硬约束：代码凌驾于 LLM

风控是本项目的「高光」：**确定性代码强制执行，LLM 无法绕过**。即使大模型给出激进提案，硬约束也会一票否决。

```mermaid
flowchart TD
    P["策略师提案<br/>TradeProposal"] --> CLAMP["编排器预夹紧<br/>杠杆∈[1,MAX]<br/>名义∈[minMarket, notionalCap]"]
    CLAMP --> HR{"enforceHardRisk<br/>确定性检查"}

    HR --> C1{"杠杆 > MAX?"}
    HR --> C2{"标的不可交易?"}
    HR --> C3{"价差 > MAX_SPREAD_BPS?<br/>(单边盘=9999bps)"}
    HR --> C4{"名义 < 市场最小?"}
    HR --> C5{"所需保证金 > 可用?"}

    C1 -->|是| VETO["🚫 强制否决 VETO<br/>hardBlocked=true"]
    C2 -->|是| VETO
    C3 -->|是| VETO
    C4 -->|是| VETO
    C5 -->|是| VETO

    C1 & C2 & C3 & C4 & C5 -->|全部否| LLMV["风控官 LLM 复审"]
    LLMV --> D{"LLM decision?"}
    D -->|VETO| VETO
    D -->|APPROVE| OK["✅ 通过<br/>adjustedNotional = min(cap, LLM)"]

    VETO --> END["不执行，进入审计"]
    OK --> EXEC["交易员执行 → MetaMask 签名"]

    classDef veto fill:#fee2e2,stroke:#dc2626,color:#7f1d1d;
    classDef ok fill:#dcfce7,stroke:#16a34a,color:#14532d;
    class VETO,END veto;
    class OK,EXEC ok;
```

### 风控阈值（`riskConfig`，均可由 `.env.local` 覆盖）

| 参数 | 环境变量 | 默认 | 含义 |
|---|---|---|---|
| `minNotionalUsd` | `RISK_MIN_NOTIONAL_USD` | 1 | 最小名义本金（USD），匹配 Injective 永续最小单 |
| `maxNotionalUsd` | `RISK_MAX_NOTIONAL_USD` | 3000 | 单笔名义硬上限 |
| `maxLeverage` | `RISK_MAX_LEVERAGE` | 5 | 风控官可批准的最大杠杆 |
| `maxSpreadBps` | `RISK_MAX_SPREAD_BPS` | 50 | 买卖价差上限（bp），超过判定流动性不足 |
| `treasuryMarginFraction` | `RISK_TREASURY_MARGIN_FRACTION` | 1 | 单笔可用保证金占国库比例 |
| `treasuryNotionalFraction` | `RISK_TREASURY_NOTIONAL_FRACTION` | 0.25 | 单笔名义占国库比例 |

> **单边盘判定**：若订单簿只有一侧报价，`spreadBps` 直接置为 `9999`，必然触发价差否决，重现「风控否决错误提案」的高光场景。

---

## ✍️ 真实链上下单：MetaMask 客户端签名

收到 `execute` 事件后，浏览器向服务端请求**预备订单参数**（链上数学全在服务端算），再由 MetaMask 签名广播。**服务端不接触私钥**。

```mermaid
sequenceDiagram
    autonumber
    participant U as 战情室 UI
    participant WC as WalletProvider
    participant RT as /api/trade/prepare
    participant TRD as injective/trade.ts
    participant INJ as Injective Indexer
    participant WS as wallet/strategy.ts
    participant MM as 🦊 MetaMask
    participant EVM as Injective EVM RPC

    U->>RT: POST {marketId, direction, notional, leverage, address}
    RT->>TRD: prepareTrade(req)
    TRD->>INJ: fetchMarket + fetchOrderbookV2
    INJ-->>TRD: 报价/小数位/minNotional
    TRD->>TRD: 计算限价(滑点)/数量/保证金<br/>定点换算 to ChainPrice/Quantity/Margin
    TRD-->>RT: PreparedTrade
    RT-->>U: {ok, prepared}

    U->>WC: executeTrade(prepared)
    WC->>WS: broadcastPreparedTrade(prepared, wallet)
    WS->>WS: 构造 MsgDeposit(充保证金)<br/>+ MsgCreateDerivativeMarketOrder
    WS->>MM: broadcastV2 (EIP-712 V2 签名)
    MM-->>U: 弹窗请求签名
    MM->>EVM: 广播已签名交易
    EVM-->>WS: { txHash }
    WS-->>WC: txHash
    WC-->>U: 展示 txHash + 浏览器链接
```

> **设计要点**：一笔交易在单次签名里打包 `MsgDeposit`（充保证金）+ `MsgCreateDerivativeMarketOrder`（市价单），用户只需签一次。

---

## 🔁 可靠性与容灾

公共 sentry 集群偶发 503，`injective/client.ts` 实现端点自动选择 + 重试。

```mermaid
stateDiagram-v2
    [*] --> 未选择
    未选择 --> 探测Sentry: activeEndpoints()
    探测Sentry --> 已缓存Sentry: probe 成功
    探测Sentry --> 探测K8s: probe 失败
    探测K8s --> 已缓存K8s: probe 成功
    探测K8s --> 已缓存Sentry: 均失败(兜底首个)

    已缓存Sentry --> 调用中: derivativesApi/...
    已缓存K8s --> 调用中
    调用中 --> 成功: withRetry 通过
    调用中 --> 重试: 瞬时错误(503/timeout/econn)
    重试 --> 调用中: 退避 350ms*(i+1)
    重试 --> 清缓存: 连续 3 次失败
    清缓存 --> 未选择: 下次重新选端点
    成功 --> [*]
```

- **端点候选**：测试网 `[Testnet, TestnetK8s]`，主网 `[Mainnet]`。
- **探测**：以 `fetchMarkets()` 作为健康检查，首个健康端点进程级缓存。
- **`withRetry`**：仅对瞬时错误重试 3 次、指数退避；末次失败清空缓存以便下次重选。

---

## 🚀 快速开始

```bash
pnpm install

# 1) 配置环境变量
cp .env.example .env.local
#    - 填入 LLM_API_KEY（支持 DeepSeek 等 OpenAI 兼容接口）

# 2) 启动
pnpm dev          # http://localhost:3000

# 3) 浏览器连接 MetaMask（切换到 Injective 测试网）即可真实下单
#    到 https://testnet.faucet.injective.network/ 领取 INJ(gas) 与 USDT(保证金)
```

> 真实下单由浏览器里**你自己的 MetaMask** 签名，服务端不持有任何下单私钥。
>
> 未配置 `LLM_API_KEY` 时，决策战情室会提示需要配置（行情/账户查询仍为真实数据）。

### 环境变量

| 变量 | 说明 | 默认 |
|---|---|---|
| `LLM_BASE_URL` | OpenAI 兼容接口地址 | `https://api.deepseek.com/v1` |
| `LLM_API_KEY` | 大模型 API Key | **必填** |
| `LLM_MODEL` | 模型名 | `deepseek-chat` |
| `INJECTIVE_NETWORK` / `NEXT_PUBLIC_INJECTIVE_NETWORK` | `testnet` / `mainnet` | `testnet` |
| `FUND_INCEPTION_CAPITAL` | 净值基准本金(USD) | `100000` |
| `RISK_*` | 风控阈值（见上表） | 见上表 |
| `INJECTIVE_PRIVATE_KEY` | 测试网私钥，仅 `gen:agents` 注册用 | 可选 |
| `PINATA_JWT` | IPFS 上传 Agent Card，仅 `gen:agents` 用 | 可选 |

### 项目结构

```
app/
  page.tsx                指挥中心（NAV、五角色、实时市场）
  war-room/page.tsx       决策战情室（流式辩论 + 真实下单）
  ledger/page.tsx         审计账本（决策历史 + 持仓 + 评分）
  api/
    debate/route.ts       SSE 辩论编排
    market/route.ts       行情快照
    portfolio/route.ts    资产 / 持仓
    trade/prepare/route.ts  预备订单参数
components/                UI 组件（花名册、市场看板、战情室、账本…）
lib/
  agents/                 角色 prompt · 辩论编排 · 风控 · 类型 · 身份注册表
  injective/              client(容灾) · market · portfolio · trade · tokens
  llm/                    OpenAI 兼容流式客户端
  wallet/                 strategy(MetaMask) · wallet-context
  config.ts               网络 / LLM / 风控配置
scripts/                  generate-wallet · register-agents (ERC-8004)
```

---

## 🪪 链上身份（ERC-8004）

五个 Agent 可通过官方 `@injective/agent-sdk` 注册为 **ERC-8004 身份 NFT**，在 [agents.injective.com](https://agents.injective.com/) / 8004scan 可检索。该流程为**一次性、离线**执行，不影响运行时辩论与下单。

```mermaid
flowchart LR
    A["pnpm gen:agents"] --> B["register-agents.sh<br/>clone+build 官方 SDK 到 .tooling/"]
    B --> C["register-agents.mjs"]
    C --> D["读取 .env.local<br/>INJECTIVE_PRIVATE_KEY + PINATA_JWT"]
    D --> E["createAgentClientFromEnv()"]
    E --> F{"逐个注册 5 个 Agent"}
    F --> G["上传 Agent Card 到 IPFS<br/>(Pinata)"]
    G --> H["链上铸造 ERC-8004 身份 NFT"]
    H --> I["写入 lib/agents/registry.json"]
    I --> J["指挥中心展示<br/>'ERC-8004 #id' 徽章"]

    classDef inj fill:#0ee5b0,stroke:#047857,color:#062b22;
    class E,F,H inj;
```

```bash
# 前置：.env.local 配好 INJECTIVE_PRIVATE_KEY（注册者，需少量测试网 INJ）+ PINATA_JWT
pnpm gen:agents
```

> 未注册时徽章显示「链上身份待注册」，不影响任何功能。

---

## 🔒 安全设计

| 风险 | 设计对策 |
|---|---|
| **私钥泄露** | 服务端**永不持有下单私钥**；交易由浏览器 MetaMask 签名。`INJECTIVE_PRIVATE_KEY` 仅用于一次性 ERC-8004 注册。 |
| **LLM 越权交易** | 杠杆/名义/价差/保证金由确定性 `enforceHardRisk` 强制，LLM 仅在硬约束内做「二次否决」。 |
| **劣质流动性** | 单边订单簿 `spreadBps=9999` 必被否决。 |
| **过度下单** | `notionalCap` 按真实链上净值（非配置本金）限制仓位。 |
| **SSR 崩溃** | 钱包 SDK 触碰 `window`，全部 `dynamic import()` 隔离在客户端。 |
| **打包失败** | 仅挂载 `EvmWalletStrategy`(MetaMask)，规避 Ledger/Trezor 导致的 Turbopack 打包失败。 |

---

> 📖 完整详细设计（数据模型、类图、时序图）见 **[`详细设计.md`](./详细设计.md)**。
>
> ⚠️ 仅用于演示与黑客松，**非投资建议**。
