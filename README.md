<div align="center">

# 🧠 Hivemind

**A Multi-Agent, On-Chain Autonomous Hedge Fund on Injective**

Five specialized AI agents — Researcher, Strategist, Risk Officer, Trader, Auditor —
collaborate, debate, and check each other like a real fund desk, with a deterministic
risk gate holding veto power, executing **real perpetual trades on Injective**, fully auditable on-chain.

<br/>

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-149eca?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)
![Tailwind](https://img.shields.io/badge/Tailwind-v4-38bdf8?logo=tailwindcss)
![Injective](https://img.shields.io/badge/Injective-SDK--TS%201.20-0ee5b0)
![pnpm](https://img.shields.io/badge/pnpm-10-f69220?logo=pnpm)

[English](./README.md) · [简体中文](./README.zh-CN.md)

</div>

---

## ✨ Highlights

| | Feature | What it means |
|---|---|---|
| 🤝 | **Collaborative Intelligence** | Five independent AI personas debate in a structured loop: *Research → Propose → Challenge → Veto/Vote → Execute → Audit*. |
| ⛓️ | **Real On-Chain Execution** | Approved trades place **real perpetual market orders** via `@injectivelabs/sdk-ts`, returning a genuine `txHash` and explorer link. |
| 🛡️ | **Deterministic Risk Gate** | Leverage, notional caps, and liquidity/spread are enforced by **code, not the LLM** — the model cannot bypass the veto. |
| 🔑 | **Trustless by Design** | The server **never holds an order-signing private key**; trades are signed in the browser by **your own MetaMask**. |
| 📡 | **Streaming Visualization** | The full debate streams token-by-token over SSE into the War Room, with proposal cards, veto badges, and on-chain receipts. |
| 🚀 | **Endpoint Failover** | When the public sentry cluster returns 503, the client auto-switches to the k8s cluster and retries with backoff. |
| 🪪 | **On-Chain Identity** | Each agent can be registered as an [ERC-8004](https://eips.ethereum.org/EIPS/eip-8004) identity NFT, discoverable on [agents.injective.com](https://agents.injective.com/). |

---

## 🏗️ Architecture Overview

Hivemind is a full-stack Next.js app split into three layers: the **browser (with wallet signing)**,
the **Next.js server (orchestration + on-chain reads)**, and **external dependencies (Injective chain / LLM)**.
The key design principle: **on-chain "reads" live on the server, on-chain "writes" live on the client.**

```mermaid
graph TB
    subgraph Browser["🌐 Browser (Client)"]
        UI["Command Center / War Room / Ledger<br/>(React 19 + Motion)"]
        WC["WalletProvider<br/>wallet-context.tsx"]
        WS["wallet/strategy.ts<br/>MetaMask sign + broadcast"]
        MM["🦊 MetaMask<br/>(EIP-712 V2 signing)"]
        LS["localStorage<br/>decision ledger"]
    end

    subgraph Server["⚙️ Next.js Server (App Router / Node runtime)"]
        subgraph API["API Routes"]
            RD["/api/debate (SSE)"]
            RM["/api/market"]
            RP["/api/portfolio"]
            RT["/api/trade/prepare"]
        end
        ORC["agents/orchestrator.ts<br/>5-role debate orchestration"]
        RISK["agents/limits.ts<br/>deterministic hard risk gate"]
        INJR["injective/*<br/>client / market / portfolio / trade"]
        LLMC["llm/client.ts<br/>OpenAI-compatible streaming"]
    end

    subgraph External["☁️ External"]
        LLM["LLM API<br/>(DeepSeek / OpenAI-compatible)"]
        subgraph INJ["Injective Chain"]
            IDX["Indexer gRPC<br/>(market/orderbook/positions)"]
            CHAIN["Chain gRPC<br/>(Bank/balance)"]
            EVM["Injective EVM JSON-RPC<br/>(signing network)"]
        end
    end

    UI --> WC --> WS --> MM
    UI -->|"fetch SSE"| RD
    UI -->|"GET"| RM
    UI -->|"GET"| RP
    UI -->|"POST prepare order"| RT
    UI --> LS

    RD --> ORC
    ORC --> RISK
    ORC --> LLMC
    ORC --> INJR
    RM --> INJR
    RP --> INJR
    RT --> INJR

    LLMC -->|"stream"| LLM
    INJR -->|"read markets/positions/balance"| IDX
    INJR --> CHAIN
    MM -->|"broadcastV2 write tx"| EVM

    classDef inj fill:#0ee5b0,stroke:#047857,color:#062b22;
    classDef client fill:#dbeafe,stroke:#2563eb,color:#0b2447;
    classDef server fill:#ede9fe,stroke:#7c3aed,color:#2e1065;
    class INJ,IDX,CHAIN,EVM,WS inj;
    class UI,WC,MM,LS client;
    class ORC,RISK,INJR,LLMC server;
```

### Three Pages

| Route | Page | Responsibility |
|---|---|---|
| `app/page.tsx` | **Command Center** | Five-agent roster (with ERC-8004 badges), live perpetual market board, wallet connection |
| `app/war-room/page.tsx` | **War Room** | Streaming SSE debate, proposal cards / veto badges, real MetaMask order placement |
| `app/ledger/page.tsx` | **Audit Ledger** | Decision history, current positions, team scores (persisted in localStorage) |

---

## 🔌 The Injective Stack (Core)

Hivemind uses the official Injective SDK matrix for both **on-chain reads** and **on-chain trade execution**.

```mermaid
graph LR
    subgraph App["Hivemind App Layer"]
        direction TB
        S["Server read path"]
        C["Client write path"]
    end

    subgraph SDK["@injectivelabs Official SDK"]
        direction TB
        NET["@injectivelabs/networks<br/>getNetworkEndpoints / Network"]
        TYPES["@injectivelabs/ts-types<br/>ChainId / EvmChainId"]
        UTILS["@injectivelabs/utils<br/>BigNumberInBase"]
        SDKTS["@injectivelabs/sdk-ts<br/>gRPC API + Msg + fixed-point"]
        WCORE["@injectivelabs/wallet-core<br/>BaseWalletStrategy / MsgBroadcaster"]
        WEVM["@injectivelabs/wallet-evm<br/>EvmWalletStrategy (MetaMask)"]
    end

    subgraph Chain["Injective Blockchain"]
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

### SDK Dependencies

| Package | Role in this project |
|---|---|
| `@injectivelabs/sdk-ts` | Indexer/Chain gRPC clients, `Msg*` trade messages, on-chain fixed-point conversion, subaccount/address derivation |
| `@injectivelabs/networks` | `getNetworkEndpoints`, `Network` enum (Testnet / TestnetK8s / Mainnet) selection and failover |
| `@injectivelabs/ts-types` | `ChainId` (Cosmos chain ID) and `EvmChainId` (embedded in the EIP-712 domain) |
| `@injectivelabs/utils` | `BigNumberInBase` high-precision amount math (6/18 decimals) |
| `@injectivelabs/wallet-core` | `BaseWalletStrategy`, `MsgBroadcaster` (`broadcastV2` for EIP-712 V2 signed tx) |
| `@injectivelabs/wallet-evm` | `EvmWalletStrategy`, mounting only the MetaMask handler |

### Dual Chain-ID Design (a common pitfall)

Injective is both a Cosmos chain and a native EVM, so **both** chain IDs must be correct when signing:

| Config | Testnet | Mainnet | Purpose |
|---|---|---|---|
| `chainId` (Cosmos) | `ChainId.Testnet` | `ChainId.Mainnet` | Tx signing / broadcast |
| `evmChainId` (EVM) | `1439` | `1776` | Embedded in EIP-712 V2 domain; MetaMask must be on this network to produce a valid signature |

---

## 🤖 The Five Agents

| Role | Name | ERC-8004 type | Responsibility |
|---|---|---|---|
| 🔵 Researcher | **Atlas** | `data` | Fetches market data, funding rates & liquidity; produces a research brief |
| 🟣 Strategist | **Vega** | `portfolio` | Turns research into an executable trade proposal (ticker, direction, size) |
| 🔴 Risk Officer | **Cerberus** | `other` | Holds veto power; checks leverage / caps / spread / margin |
| 🟦 Trader | **Mercury** | `trading` | Executes a real perpetual market order on Injective |
| 🟢 Auditor | **Themis** | `other` | Post-trade attribution, records, and team scoring |

Each agent has its own persona `systemPrompt` (`lib/agents/roles.ts`). The strategist, risk officer,
and auditor emit structured JSON in fenced code blocks, parsed by `parseJsonFromText`.

---

## 🔄 Debate Flow (SSE)

The main flow embodies *Research → Propose → Risk Veto/Approve → Execute → Audit*.

```mermaid
sequenceDiagram
    autonumber
    participant U as Browser (War Room)
    participant API as /api/debate (SSE)
    participant ORC as orchestrator.runDebate
    participant INJ as Injective Indexer
    participant LLM as LLM API
    participant RG as Risk Gate (limits.ts)

    U->>API: POST {focusTicker, injectiveAddress}
    API->>API: isLlmConfigured() check
    par Parallel on-chain fetch
        API->>INJ: fetchMarketsOverview(8)
        API->>INJ: fetchTreasury(address)
    end
    INJ-->>API: market snapshot + NAV
    API-->>U: data: {type:"meta", treasuryUsd}

    API->>ORC: runDebate({markets, treasury, focus})

    Note over ORC,LLM: ① Researcher Atlas
    ORC->>LLM: stream(research brief prompt)
    LLM-->>U: data: {type:"token"} … token by token
    ORC-->>U: data: {type:"message"}

    Note over ORC,LLM: ② Strategist Vega
    ORC->>LLM: stream(proposal + JSON)
    ORC->>ORC: parseJson + clamp(leverage/notional)
    ORC-->>U: data: {type:"proposal"}

    Note over ORC,RG: ③ Risk Officer Cerberus (hard checks first)
    ORC->>RG: enforceHardRisk(proposal, market, treasury)
    RG-->>ORC: {hardBlocked, reasons, cap}
    ORC->>LLM: stream(review + JSON verdict)
    alt Hard block OR LLM veto
        ORC-->>U: data: {type:"verdict", decision:"VETO"}
    else Approve
        ORC-->>U: data: {type:"verdict", decision:"APPROVE", adjustedNotional}
        Note over ORC,LLM: ④ Trader Mercury
        ORC->>LLM: stream(execution confirm)
        ORC-->>U: data: {type:"execute", intent}
    end

    Note over ORC,LLM: ⑤ Auditor Themis
    ORC->>LLM: stream(review + score JSON)
    ORC-->>U: data: {type:"score"}
    ORC-->>U: data: {type:"done"}
    U->>U: saveDecision() to local ledger
```

---

## 🛡️ The Risk Gate — Code Wins Over the LLM

The risk gate is the project's centerpiece: **deterministic code enforces the limits; the LLM cannot bypass it.**
Even if the model returns an aggressive proposal, the hard gate vetoes it.

```mermaid
flowchart TD
    P["Strategist proposal<br/>TradeProposal"] --> CLAMP["Orchestrator pre-clamp<br/>leverage∈[1,MAX]<br/>notional∈[minMarket, notionalCap]"]
    CLAMP --> HR{"enforceHardRisk<br/>deterministic checks"}

    HR --> C1{"leverage > MAX?"}
    HR --> C2{"ticker not tradable?"}
    HR --> C3{"spread > MAX_SPREAD_BPS?<br/>(one-sided book = 9999bps)"}
    HR --> C4{"notional < market min?"}
    HR --> C5{"required margin > available?"}

    C1 -->|yes| VETO["🚫 Forced VETO<br/>hardBlocked=true"]
    C2 -->|yes| VETO
    C3 -->|yes| VETO
    C4 -->|yes| VETO
    C5 -->|yes| VETO

    C1 & C2 & C3 & C4 & C5 -->|all no| LLMV["Risk Officer LLM review"]
    LLMV --> D{"LLM decision?"}
    D -->|VETO| VETO
    D -->|APPROVE| OK["✅ Approved<br/>adjustedNotional = min(cap, LLM)"]

    VETO --> END["Not executed → go to audit"]
    OK --> EXEC["Trader executes → MetaMask sign"]

    classDef veto fill:#fee2e2,stroke:#dc2626,color:#7f1d1d;
    classDef ok fill:#dcfce7,stroke:#16a34a,color:#14532d;
    class VETO,END veto;
    class OK,EXEC ok;
```

### Risk Thresholds (`riskConfig`, all overridable via `.env.local`)

| Param | Env var | Default | Meaning |
|---|---|---|---|
| `minNotionalUsd` | `RISK_MIN_NOTIONAL_USD` | 1 | Minimum notional (USD), matching Injective's perp minimum |
| `maxNotionalUsd` | `RISK_MAX_NOTIONAL_USD` | 3000 | Hard per-trade notional cap |
| `maxLeverage` | `RISK_MAX_LEVERAGE` | 5 | Maximum leverage the risk officer may approve |
| `maxSpreadBps` | `RISK_MAX_SPREAD_BPS` | 50 | Max bid/ask spread (bps); above this = insufficient liquidity |
| `treasuryMarginFraction` | `RISK_TREASURY_MARGIN_FRACTION` | 1 | Fraction of treasury usable as margin per trade |
| `treasuryNotionalFraction` | `RISK_TREASURY_NOTIONAL_FRACTION` | 0.25 | Fraction of treasury allowed as notional per trade |

> **One-sided book rule:** if an orderbook has only one side, `spreadBps` is forced to `9999`, guaranteeing a spread veto — recreating the "risk officer rejects a bad proposal" highlight moment.

---

## ✍️ Real On-Chain Execution — Client-Side MetaMask Signing

On an `execute` event, the browser asks the server for **prepared order params** (all on-chain math runs
server-side), then MetaMask signs and broadcasts. **The server never touches a private key.**

```mermaid
sequenceDiagram
    autonumber
    participant U as War Room UI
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
    INJ-->>TRD: quotes / decimals / minNotional
    TRD->>TRD: compute limit price (slippage) / qty / margin<br/>to ChainPrice/Quantity/Margin
    TRD-->>RT: PreparedTrade
    RT-->>U: {ok, prepared}

    U->>WC: executeTrade(prepared)
    WC->>WS: broadcastPreparedTrade(prepared, wallet)
    WS->>WS: build MsgDeposit (margin)<br/>+ MsgCreateDerivativeMarketOrder
    WS->>MM: broadcastV2 (EIP-712 V2 signature)
    MM-->>U: signature prompt
    MM->>EVM: broadcast signed tx
    EVM-->>WS: { txHash }
    WS-->>WC: txHash
    WC-->>U: show txHash + explorer link
```

> **Design note:** a single signature packs both `MsgDeposit` (fund margin) and `MsgCreateDerivativeMarketOrder` (market order) — the user signs only once.

---

## 🔁 Reliability & Failover

The public sentry cluster occasionally returns 503, so `injective/client.ts` implements endpoint
auto-selection plus retry.

```mermaid
stateDiagram-v2
    [*] --> Unselected
    Unselected --> ProbeSentry: activeEndpoints()
    ProbeSentry --> CachedSentry: probe ok
    ProbeSentry --> ProbeK8s: probe fail
    ProbeK8s --> CachedK8s: probe ok
    ProbeK8s --> CachedSentry: both fail (fallback first)

    CachedSentry --> Calling: derivativesApi/...
    CachedK8s --> Calling
    Calling --> Success: withRetry ok
    Calling --> Retry: transient err (503/timeout/econn)
    Retry --> Calling: backoff 350ms*(i+1)
    Retry --> ClearCache: 3 consecutive failures
    ClearCache --> Unselected: re-select next time
    Success --> [*]
```

- **Candidates:** testnet `[Testnet, TestnetK8s]`, mainnet `[Mainnet]`.
- **Probe:** uses `fetchMarkets()` as a health check; the first healthy endpoint is cached process-wide.
- **`withRetry`:** retries only transient errors 3× with exponential backoff; clears the cache on the final failure so the next call re-selects.

---

## 🚀 Quick Start

```bash
pnpm install

# 1) Configure environment
cp .env.example .env.local
#    - set LLM_API_KEY (DeepSeek or any OpenAI-compatible endpoint)

# 2) Run
pnpm dev          # http://localhost:3000

# 3) Connect MetaMask (switch to Injective testnet) to place real orders
#    Grab INJ (gas) + USDT (margin) at https://testnet.faucet.injective.network/
```

> Real orders are signed by **MetaMask in your browser**, using **your own connected wallet** — the server holds no order-signing key.
>
> Without `LLM_API_KEY`, the War Room prompts you to configure it (market/account queries still return real data).

### Environment Variables

| Variable | Description | Default |
|---|---|---|
| `LLM_BASE_URL` | OpenAI-compatible endpoint | `https://api.deepseek.com/v1` |
| `LLM_API_KEY` | LLM API key | **required** |
| `LLM_MODEL` | Model name | `deepseek-chat` |
| `INJECTIVE_NETWORK` / `NEXT_PUBLIC_INJECTIVE_NETWORK` | `testnet` / `mainnet` | `testnet` |
| `FUND_INCEPTION_CAPITAL` | NAV baseline capital (USD) | `100000` |
| `RISK_*` | Risk thresholds (see above) | see table |
| `INJECTIVE_PRIVATE_KEY` | Testnet key, only for `gen:agents` registration | optional |
| `PINATA_JWT` | IPFS upload for Agent Cards, only for `gen:agents` | optional |

### Project Structure

```
app/
  page.tsx                Command Center (nav, 5 agents, live market)
  war-room/page.tsx       War Room (streaming debate + real trade)
  ledger/page.tsx         Audit Ledger (history + positions + scores)
  api/
    debate/route.ts       SSE debate orchestration
    market/route.ts       market snapshot
    portfolio/route.ts    assets / positions
    trade/prepare/route.ts  prepared order params
components/                UI components (roster, market board, debate room, ledger…)
lib/
  agents/                 roles · orchestrator · limits · types · registry
  injective/              client (failover) · market · portfolio · trade · tokens
  llm/                    OpenAI-compatible streaming client
  wallet/                 strategy (MetaMask) · wallet-context
  config.ts               network / LLM / risk config
scripts/                  generate-wallet · register-agents (ERC-8004)
```

---

## 🪪 On-Chain Identity (ERC-8004)

The five agents can be registered as **ERC-8004 identity NFTs** via the official `@injective/agent-sdk`,
discoverable on [agents.injective.com](https://agents.injective.com/) / 8004scan. This is a **one-time, offline**
step that does not affect runtime debate or trading.

```mermaid
flowchart LR
    A["pnpm gen:agents"] --> B["register-agents.sh<br/>clone+build official SDK to .tooling/"]
    B --> C["register-agents.mjs"]
    C --> D["read .env.local<br/>INJECTIVE_PRIVATE_KEY + PINATA_JWT"]
    D --> E["createAgentClientFromEnv()"]
    E --> F{"register 5 agents"}
    F --> G["upload Agent Card to IPFS<br/>(Pinata)"]
    G --> H["mint ERC-8004 identity NFT"]
    H --> I["write lib/agents/registry.json"]
    I --> J["Command Center shows<br/>'ERC-8004 #id' badge"]

    classDef inj fill:#0ee5b0,stroke:#047857,color:#062b22;
    class E,F,H inj;
```

> Unregistered agents show "identity pending" — all features keep working.

---

## 🔒 Security

| Risk | Mitigation |
|---|---|
| **Private-key leak** | Server **never** holds an order-signing key; trades are signed by browser MetaMask. `INJECTIVE_PRIVATE_KEY` is only for one-time ERC-8004 registration. |
| **LLM over-trading** | Leverage/notional/spread/margin enforced by deterministic `enforceHardRisk`; the LLM only does a "second veto" within hard limits. |
| **Bad liquidity** | One-sided orderbook forces `spreadBps=9999` and is always vetoed. |
| **Over-sizing** | `notionalCap` limits positions by real on-chain NAV, not configured capital. |
| **SSR crash** | Wallet SDK touching `window` is isolated via `dynamic import()` on the client. |
| **Bundling failure** | Only `EvmWalletStrategy` (MetaMask) is mounted, avoiding Ledger/Trezor pulling in Turbopack build failures. |

---

> 📖 For the full design doc (data models, class diagrams, sequence diagrams), see **[`详细设计.md`](./详细设计.md)**.
>
> ⚠️ For demo / hackathon purposes only. **Not investment advice.**


