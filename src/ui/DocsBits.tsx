"use client";
import { useEffect, useState } from "react";

export function CopyText({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="copybtn"
      onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }).catch(() => {})}
    >
      {done ? "Copied" : label}
    </button>
  );
}

type Pair = { configured: boolean; launchesEnabled: boolean; waitingForMainCoin?: boolean; mint?: string };

/** Live launch status, read from /api/pair. */
export function LaunchStatus() {
  const [pair, setPair] = useState<Pair | null>(null);
  useEffect(() => {
    fetch("/api/pair").then((r) => r.json()).then(setPair).catch(() => setPair({ configured: false, launchesEnabled: false }));
  }, []);
  if (!pair) return <p className="statusline">Checking launch status…</p>;
  if (pair.launchesEnabled) return <p className="statusline is-open"><span /> Launching is open.</p>;
  if (pair.waitingForMainCoin) return <p className="statusline is-wait"><span /> Launching opens as soon as the main coin is live on pump.fun. You can create and save a slop now.</p>;
  return <p className="statusline is-wait"><span /> Launching is paused right now.</p>;
}

export function MainCoin() {
  const [mint, setMint] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/pair").then((r) => r.json()).then((p: Pair) => setMint(p.mint ?? null)).catch(() => {});
  }, []);
  if (!mint) return null;
  return (
    <div className="cabox">
      <code>{mint}</code>
      <CopyText text={mint} label="Copy CA" />
    </div>
  );
}
