// Minimal injected-wallet support (Phantom, Solflare, Backpack). The user's wallet signs; we never see keys.
import type { VersionedTransaction } from "@solana/web3.js";

type Injected = {
  publicKey?: { toString(): string } | null;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<unknown>;
  disconnect?: () => Promise<void>;
  signTransaction: <T extends VersionedTransaction>(tx: T) => Promise<T>;
};

export type WalletOption = { id: string; name: string; provider: Injected };

export function detectWallets(): WalletOption[] {
  if (typeof window === "undefined") return [];
  const w = window as unknown as Record<string, unknown> & {
    phantom?: { solana?: Injected & { isPhantom?: boolean } };
    solflare?: Injected & { isSolflare?: boolean };
    backpack?: (Injected & { isBackpack?: boolean }) & { solana?: Injected };
    solana?: Injected;
  };
  const out: WalletOption[] = [];
  if (w.phantom?.solana?.isPhantom) out.push({ id: "phantom", name: "Phantom", provider: w.phantom.solana });
  if (w.solflare?.isSolflare) out.push({ id: "solflare", name: "Solflare", provider: w.solflare });
  if (w.backpack) out.push({ id: "backpack", name: "Backpack", provider: (w.backpack.solana ?? w.backpack) as Injected });
  if (!out.length && w.solana) out.push({ id: "injected", name: "Browser wallet", provider: w.solana });
  return out;
}

export async function connectWallet(opt: WalletOption): Promise<string> {
  const res = (await opt.provider.connect()) as { publicKey?: { toString(): string } } | boolean | undefined;
  const pk = (typeof res === "object" && res?.publicKey) || opt.provider.publicKey;
  if (!pk) throw new Error("wallet_did_not_return_a_key");
  return pk.toString();
}
