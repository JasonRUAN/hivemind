"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import type { PreparedTrade } from "@/lib/injective/trade";
import {
  broadcastPreparedTrade,
  connectMetamask,
  disconnectWallet,
} from "@/lib/wallet/strategy";

type WalletStatus = "disconnected" | "connecting" | "connected";

interface WalletState {
  status: WalletStatus;
  injectiveAddress: string | null;
  ethereumAddress: string | null;
  error: string | null;
  hasMetamask: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  executeTrade: (prepared: PreparedTrade) => Promise<{ txHash: string }>;
}

const WalletContext = createContext<WalletState | null>(null);

const STORAGE_KEY = "hivemind:wallet-connected";

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<WalletStatus>("disconnected");
  const [injectiveAddress, setInjectiveAddress] = useState<string | null>(null);
  const [ethereumAddress, setEthereumAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasMetamask, setHasMetamask] = useState(false);

  const connect = useCallback(async () => {
    setError(null);
    setStatus("connecting");
    try {
      const wallet = await connectMetamask();
      setInjectiveAddress(wallet.injectiveAddress);
      setEthereumAddress(wallet.ethereumAddress);
      setStatus("connected");
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch (err) {
      setStatus("disconnected");
      setInjectiveAddress(null);
      setEthereumAddress(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const disconnect = useCallback(async () => {
    await disconnectWallet();
    setStatus("disconnected");
    setInjectiveAddress(null);
    setEthereumAddress(null);
    setError(null);
    window.localStorage.removeItem(STORAGE_KEY);
  }, []);

  const executeTrade = useCallback(
    async (prepared: PreparedTrade) => {
      if (!injectiveAddress || !ethereumAddress) {
        throw new Error("钱包未连接。");
      }
      return broadcastPreparedTrade(prepared, {
        injectiveAddress,
        ethereumAddress,
      });
    },
    [injectiveAddress, ethereumAddress],
  );

  // Detect MetaMask + silent reconnect if previously authorized.
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const eth = (window as any).ethereum;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHasMetamask(Boolean(eth));
    if (eth && window.localStorage.getItem(STORAGE_KEY) === "1") {
      void connect();
    }
    if (!eth?.on) return;
    const handleAccountsChanged = (accounts: string[]) => {
      if (!accounts || accounts.length === 0) {
        void disconnect();
      } else {
        void connect();
      }
    };
    eth.on("accountsChanged", handleAccountsChanged);
    return () => {
      eth.removeListener?.("accountsChanged", handleAccountsChanged);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<WalletState>(
    () => ({
      status,
      injectiveAddress,
      ethereumAddress,
      error,
      hasMetamask,
      connect,
      disconnect,
      executeTrade,
    }),
    [
      status,
      injectiveAddress,
      ethereumAddress,
      error,
      hasMetamask,
      connect,
      disconnect,
      executeTrade,
    ],
  );

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  );
}

export function useWallet(): WalletState {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet 必须在 <WalletProvider> 内使用");
  }
  return ctx;
}
