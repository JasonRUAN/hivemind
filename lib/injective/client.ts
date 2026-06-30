import { getNetworkEndpoints, Network } from "@injectivelabs/networks";
import type { NetworkEndpoints } from "@injectivelabs/networks";
import {
  ChainGrpcBankApi,
  IndexerGrpcAccountPortfolioApi,
  IndexerGrpcDerivativesApi,
  IndexerGrpcSpotApi,
} from "@injectivelabs/sdk-ts";

import { injectiveConfig } from "@/lib/config";

// Ordered endpoint candidates. The public sentry cluster occasionally returns
// 503s, so we transparently fail over to the k8s cluster.
const CANDIDATES: NetworkEndpoints[] = injectiveConfig.isTestnet
  ? [
      getNetworkEndpoints(Network.Testnet),
      getNetworkEndpoints(Network.TestnetK8s),
    ]
  : [getNetworkEndpoints(Network.Mainnet)];

let cached: NetworkEndpoints | null = null;
let selecting: Promise<NetworkEndpoints> | null = null;

function isTransient(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return /unavailable|503|502|econn|etimedout|fetch failed|network|timeout|socket/.test(
    msg,
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function probe(ep: NetworkEndpoints): Promise<boolean> {
  try {
    await new IndexerGrpcDerivativesApi(ep.indexer).fetchMarkets();
    return true;
  } catch {
    return false;
  }
}

/** Picks the first healthy endpoint set and caches it for the process. */
export async function activeEndpoints(): Promise<NetworkEndpoints> {
  if (cached) return cached;
  if (selecting) return selecting;
  selecting = (async () => {
    for (const ep of CANDIDATES) {
      if (await probe(ep)) {
        cached = ep;
        return ep;
      }
    }
    cached = CANDIDATES[0];
    return CANDIDATES[0];
  })();
  const result = await selecting;
  selecting = null;
  return result;
}

/** Retries a transient gRPC call a few times; on repeated failure resets the
 * cached endpoint so the next call can re-select a healthy cluster. */
export async function withRetry<T>(op: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await op();
    } catch (err) {
      lastErr = err;
      if (!isTransient(err)) throw err;
      if (i === attempts - 1) cached = null;
      await sleep(350 * (i + 1));
    }
  }
  throw lastErr;
}

export async function spotApi(): Promise<IndexerGrpcSpotApi> {
  const ep = await activeEndpoints();
  return new IndexerGrpcSpotApi(ep.indexer);
}

export async function derivativesApi(): Promise<IndexerGrpcDerivativesApi> {
  const ep = await activeEndpoints();
  return new IndexerGrpcDerivativesApi(ep.indexer);
}

export async function bankApi(): Promise<ChainGrpcBankApi> {
  const ep = await activeEndpoints();
  return new ChainGrpcBankApi(ep.grpc);
}

export async function portfolioApi(): Promise<IndexerGrpcAccountPortfolioApi> {
  const ep = await activeEndpoints();
  return new IndexerGrpcAccountPortfolioApi(ep.indexer);
}
