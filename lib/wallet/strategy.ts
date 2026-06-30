/**
 * Browser-only Injective wallet plumbing.
 *
 * The Injective wallet SDKs touch `window` at import time, so everything here
 * is loaded through dynamic `import()` inside async functions — this keeps the
 * packages out of the server bundle and avoids SSR crashes.
 */
import { getNetworkEndpoints } from "@injectivelabs/networks";

import { injectiveConfig } from "@/lib/config";
import type { PreparedTrade } from "@/lib/injective/trade";

// Native Injective EVM JSON-RPC, used so the strategy can prompt MetaMask to
// add/switch to the "Injective (Testnet)" network for EIP-712 V2 signing.
const INJECTIVE_EVM_RPC = injectiveConfig.isTestnet
  ? "https://k8s.testnet.json-rpc.injective.network"
  : "https://sentry.evm-rpc.injective.network";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let strategyPromise: Promise<any> | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let broadcasterPromise: Promise<any> | null = null;

async function getWalletStrategy() {
  if (!strategyPromise) {
    strategyPromise = (async () => {
      // We construct the strategy manually with only the MetaMask (EVM) handler
      // instead of using `@injectivelabs/wallet-strategy`, whose lazy loaders
      // pull in Ledger/Trezor packages that fail to bundle under Next/Turbopack.
      const { BaseWalletStrategy } = await import("@injectivelabs/wallet-core");
      const { EvmWalletStrategy } = await import("@injectivelabs/wallet-evm");
      const { Wallet } = await import("@injectivelabs/wallet-base");

      const evmOptions = {
        evmChainId: injectiveConfig.evmChainId,
        rpcUrl: INJECTIVE_EVM_RPC,
      };

      const base = new BaseWalletStrategy({
        chainId: injectiveConfig.chainId,
        wallet: Wallet.Metamask,
        evmOptions,
        strategies: {},
      });

      const evmStrategy = new EvmWalletStrategy({
        chainId: injectiveConfig.chainId,
        wallet: Wallet.Metamask,
        evmOptions,
        emitter: base.getEmitter(),
      });

      base.strategies[Wallet.Metamask] = evmStrategy;
      return base;
    })();
  }
  return strategyPromise;
}

async function getMsgBroadcaster() {
  if (!broadcasterPromise) {
    broadcasterPromise = (async () => {
      const { MsgBroadcaster } = await import("@injectivelabs/wallet-core");
      const walletStrategy = await getWalletStrategy();
      return new MsgBroadcaster({
        walletStrategy,
        network: injectiveConfig.network,
        chainId: injectiveConfig.chainId,
        evmChainId: injectiveConfig.evmChainId,
        endpoints: getNetworkEndpoints(injectiveConfig.network),
        simulateTx: true,
      });
    })();
  }
  return broadcasterPromise;
}

export interface ConnectedWallet {
  injectiveAddress: string;
  ethereumAddress: string;
}

/** Triggers the MetaMask connect prompt and resolves the derived addresses. */
export async function connectMetamask(): Promise<ConnectedWallet> {
  const { Wallet } = await import("@injectivelabs/wallet-base");
  const { getInjectiveAddress } = await import("@injectivelabs/sdk-ts");

  const strategy = await getWalletStrategy();
  await strategy.setWallet(Wallet.Metamask);

  const addresses: string[] = await strategy.getAddresses();
  const ethereumAddress = addresses?.[0];
  if (!ethereumAddress) {
    throw new Error("未能从 MetaMask 获取地址，请确认已授权连接。");
  }

  return {
    ethereumAddress,
    injectiveAddress: getInjectiveAddress(ethereumAddress),
  };
}

export async function disconnectWallet(): Promise<void> {
  try {
    const strategy = await getWalletStrategy();
    await strategy.disconnect?.();
  } catch {
    // ignore — provider may already be gone
  }
}

export interface BroadcastResult {
  txHash: string;
}

/**
 * Builds and broadcasts the perpetual market order as a single EIP-712 V2
 * transaction signed by MetaMask. There is no simulated path — a failure here
 * surfaces to the user.
 *
 * We deliberately do NOT send a MsgDeposit: since the v1.10 chain upgrade the
 * bank balance and the default trading subaccount (nonce 0) are merged, so the
 * order's margin is pulled directly from the wallet's bank balance. Depositing
 * into the default subaccount is now rejected by the chain with
 * "subaccount id is not valid" (exchange code 10).
 */
export async function broadcastPreparedTrade(
  prepared: PreparedTrade,
  wallet: ConnectedWallet,
): Promise<BroadcastResult> {
  const { MsgCreateDerivativeMarketOrder } = await import(
    "@injectivelabs/sdk-ts"
  );

  const orderMsg = MsgCreateDerivativeMarketOrder.fromJSON({
    injectiveAddress: wallet.injectiveAddress,
    marketId: prepared.marketId,
    subaccountId: prepared.subaccountId,
    feeRecipient: prepared.feeRecipient,
    price: prepared.chainPrice,
    quantity: prepared.chainQuantity,
    margin: prepared.chainMargin,
    orderType: prepared.orderType,
  });

  const broadcaster = await getMsgBroadcaster();
  // Native Injective EVM wallets sign with the EIP-712 V2 standard.
  const res = await broadcaster.broadcastV2({
    injectiveAddress: wallet.injectiveAddress,
    ethereumAddress: wallet.ethereumAddress,
    msgs: [orderMsg],
  });

  return { txHash: res.txHash };
}
