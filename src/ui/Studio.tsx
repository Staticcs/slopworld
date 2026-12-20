"use client";
// Creation studio: Idea → Character → Look → Review → Launch on pump.fun (paired to the main coin).
// Nothing is generated or charged until the creator presses a button that says so.
import { useCallback, useEffect, useRef, useState } from "react";
import { detectWallets, connectWallet, type WalletOption } from "./wallet";

type Character = {
  name: string; ticker: string; fusion: string; bio: string; goal: string; weakness: string; voice: string;
  occupation: string; home: string; thought: string; firstEncounter: string; size: "small" | "medium" | "large";
  locomotion: string; identityAnchors: string[];
};
type Pair = { configured: boolean; launchesEnabled: boolean; waitingForMainCoin?: boolean; ok?: boolean; mint?: string; source?: string; error?: string; network?: string; newCoinDepth?: number | null };
type Review = {
  network: string; program: string; name: string; symbol: string; mint: string; creator: string; pairedTo: string;
  metadataUri: string; image: string; priorityFeeSol: number; computeUnits: number | null; devBuy: string; irreversible: string;
};
type Saved = {
  draftId?: string; idea?: string; character?: Character; cutoutUrl?: string; tokenUrl?: string; imagesLeft?: number;
  heightPx?: number; launch?: { mint: string; signature?: string; slug?: string; pumpUrl?: string; creator?: string };
};

const KEY = "slop:studio:v1";
const HEIGHT = { small: 96, medium: 132, large: 170 };
const IDEAS = [
  "A heron with a parking meter for a chest that charges the tide for overstaying",
  "A tortoise whose shell is a vending machine that dispenses one crisp an hour",
  "A goat welded to an office chair who refuses to leave the meeting",
  "A pelican whose pouch is a filing cabinet that files paperwork by smell",
  "A walrus whose tusks are espresso grinders and who grinds beans loudly",
  "A flamingo standing on a single traffic cone it insists is a leg",
];
const ERR: Record<string, string> = {
  disabled: "AI is switched off right now.",
  budget_exhausted: "Today’s AI budget is used up. Try again tomorrow.",
  daily_limit_reached: "You’ve reached today’s portrait limit on this connection.",
  draft_image_limit: "This draft has used all its portrait attempts. Start a new one to try a different look.",
  slow_down: "Too many requests at once. Wait a few seconds.",
  image_declined: "The image model declined this one. Try rewording the idea.",
  image_failed: "The portrait didn’t come out. Your previous result is kept, so try again.",
  launches_disabled: "Launching is switched off right now.",
  simulation_failed: "pump.fun rejected this launch in a dry run, so nothing was sent and nothing was spent.",
  needs_more_detail: "Give it a bit more to work with: an animal, an object, and what it does.",
  ledger_not_configured: "Spending limits aren’t configured, so AI is paused.",
};
const say = (code?: string) => (code && ERR[code]) || "Something went wrong. Try again.";

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 202) throw Object.assign(new Error(data?.error || `http_${res.status}`), { data, status: res.status });
  return data as T;
}

export default function Studio() {
  const [s, setS] = useState<Saved>({});
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<"" | "character" | "portrait" | "prepare" | "sign" | "send" | "confirm">("");
  const [error, setError] = useState<{ msg: string; detail?: string } | null>(null);
  const [pair, setPair] = useState<Pair | null>(null);
  const [wallets, setWallets] = useState<WalletOption[]>([]);
  const [wallet, setWallet] = useState<{ opt: WalletOption; address: string } | null>(null);
  const [review, setReview] = useState<{ review: Review; tx: string } | null>(null);
  const mintRef = useRef<import("@solana/web3.js").Keypair | null>(null);
  const reqId = useRef(0);

  // restore after hydration
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try { const raw = localStorage.getItem(KEY); if (raw) setS(JSON.parse(raw)); } catch { /* ignore */ }
      setLoaded(true);
      setWallets(detectWallets());
    });
    fetch("/api/pair").then((r) => r.json()).then(setPair).catch(() => setPair({ configured: false, launchesEnabled: false }));
    return () => cancelAnimationFrame(id);
  }, []);
  const save = useCallback((patch: Partial<Saved>) => {
    setS((prev) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const step = s.launch?.slug ? 5 : review ? 4 : s.tokenUrl ? 3 : s.character ? 2 : 1;

  // ---------- actions ----------
  const writeCharacter = async () => {
    if (!s.idea || s.idea.trim().length < 4) return setError({ msg: say("needs_more_detail") });
    setBusy("character"); setError(null);
    const my = ++reqId.current;
    try {
      const r = await post<{ draftId: string; character: Character }>("/api/studio/character", { idea: s.idea, draftId: s.tokenUrl ? undefined : s.draftId });
      if (my !== reqId.current) return; // a newer request superseded this one
      save({ draftId: r.draftId, character: r.character, cutoutUrl: undefined, tokenUrl: undefined, imagesLeft: undefined, launch: undefined });
    } catch (e) {
      setError({ msg: say((e as Error).message) });
    } finally { setBusy(""); }
  };

  const makePortrait = async () => {
    if (!s.draftId || !s.character) return;
    setBusy("portrait"); setError(null);
    const my = ++reqId.current;
    try {
      const r = await post<{ cutoutUrl: string; tokenUrl: string; imagesLeft: number; character: Character }>("/api/studio/portrait", {
        draftId: s.draftId, edits: { name: s.character.name, ticker: s.character.ticker, bio: s.character.bio },
      });
      if (my !== reqId.current) return;
      save({ cutoutUrl: r.cutoutUrl, tokenUrl: r.tokenUrl, imagesLeft: r.imagesLeft, heightPx: HEIGHT[s.character.size] ?? 132 });
    } catch (e) {
      const err = e as Error & { data?: { detail?: string } };
      setError({ msg: say(err.message), detail: err.data?.detail });
    } finally { setBusy(""); }
  };

  const connect = async (opt: WalletOption) => {
    setError(null);
    try { setWallet({ opt, address: await connectWallet(opt) }); } catch (e) { setError({ msg: "Wallet connection was cancelled.", detail: (e as Error).message }); }
  };

  const prepare = async () => {
    if (!wallet || !s.draftId || !s.character) return;
    setBusy("prepare"); setError(null); setReview(null);
    try {
      const { Keypair } = await import("@solana/web3.js");
      const mint = Keypair.generate(); // the coin's address; kept in memory only, used once to co-sign the create
      mintRef.current = mint;
      const r = await post<{ tx: string; review: Review }>("/api/launch/prepare", {
        draftId: s.draftId, creator: wallet.address, mint: mint.publicKey.toBase58(),
        edits: { name: s.character.name, ticker: s.character.ticker, bio: s.character.bio },
      });
      setReview({ review: r.review, tx: r.tx });
    } catch (e) {
      const err = e as Error & { data?: { detail?: string; simulation?: { logs?: string[] } } };
      setError({ msg: say(err.message), detail: err.data?.detail ?? err.data?.simulation?.logs?.slice(-3).join("\n") });
    } finally { setBusy(""); }
  };

  const signAndLaunch = async () => {
    if (!review || !wallet || !mintRef.current || !s.draftId) return;
    setError(null);
    try {
      const { VersionedTransaction } = await import("@solana/web3.js");
      const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(review.tx), (c) => c.charCodeAt(0)));
      setBusy("sign");
      const signed = await wallet.opt.provider.signTransaction(tx); // the creator approves in their wallet
      signed.sign([mintRef.current]);
      const b64 = btoa(String.fromCharCode(...signed.serialize()));
      setBusy("send");
      const { signature } = await post<{ signature: string }>("/api/launch/send", { draftId: s.draftId, signedTx: b64 });
      save({ launch: { mint: review.review.mint, signature, creator: wallet.address } });
      await confirm(signature);
    } catch (e) {
      const err = e as Error & { data?: { detail?: string } };
      const rejected = /reject|cancel|denied/i.test(err.message);
      setError({ msg: rejected ? "You declined the signature. Nothing was sent." : say(err.message), detail: err.data?.detail });
      setBusy("");
    }
  };

  const confirm = async (signature: string) => {
    setBusy("confirm");
    for (let i = 0; i < 40; i++) {
      try {
        const r = await post<{ state: string; slug?: string; pumpUrl?: string; error?: string }>("/api/launch/confirm", { draftId: s.draftId, signature });
        if (r.state === "confirmed" && r.slug) {
          setS((prev) => {
            const next = { ...prev, launch: { ...(prev.launch ?? { mint: "" }), signature, slug: r.slug, pumpUrl: r.pumpUrl } };
            try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
            return next;
          });
          setReview(null); setBusy("");
          return;
        }
      } catch (e) {
        const err = e as Error & { data?: { error?: string } };
        if ((err as { status?: number }).status === 409) {
          setError({ msg: "The transaction failed on-chain, so no coin was created.", detail: err.data?.error });
          save({ launch: undefined }); setReview(null); setBusy("");
          return;
        }
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    setBusy("");
    setError({ msg: "Still waiting for Solana to confirm. Your launch is saved, so you can check again.", detail: signature });
  };

  const reset = () => {
    reqId.current++;
    setReview(null); setError(null); mintRef.current = null;
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    setS({});
  };

  const edit = (k: "name" | "ticker" | "bio", v: string) => s.character && save({ character: { ...s.character, [k]: k === "ticker" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) : v } });

  if (!loaded) return <div className="studio" />;
  const c = s.character;
  const pairLabel = pair?.mint ? `${pair.mint.slice(0, 4)}…${pair.mint.slice(-4)}` : "the main coin";

  return (
    <div className="studio">
      <header className="studio__top">
        <a href="/" className="create__back">← Slop City</a>
        <ol className="steps" aria-label="Progress">
          {["Idea", "Character", "Look", "Review", "Live"].map((l, i) => <li key={l} className={step === i + 1 ? "is-on" : step > i + 1 ? "is-done" : ""}>{l}</li>)}
        </ol>
        <a className="linkbtn" href="/docs#launch">How it works</a>
        {(c || s.idea) && <button type="button" className="linkbtn" onClick={reset}>Start over</button>}
      </header>

      <div className="studio__grid">
        <section className="stagebox" aria-label="Preview">
          {s.tokenUrl ? (
            <>
              <img className="coinimg" src={s.tokenUrl} alt={c ? `${c.name} coin image` : "coin image"} />
              <div className="mapstrip" aria-label="Actual size on the map">
                <img src={s.cutoutUrl} alt="" style={{ height: `${(s.heightPx ?? 132) * 0.95}px` }} />
                <span>Actual size on the map</span>
              </div>
            </>
          ) : (
            <div className="banner-hold">
              <img src="/art/brand/slopworld-banner.webp" alt="The Slopworld lineup" />
              {busy === "portrait" && <div className="rendering"><span className="dot" /> Rendering a photoreal portrait… this takes up to a minute.</div>}
            </div>
          )}
        </section>

        <section className="panelbox">
          {error && (
            <div className="alert" role="alert">
              <b>{error.msg}</b>
              {error.detail && <pre>{error.detail}</pre>}
            </div>
          )}

          {step === 1 && (
            <>
              <h1>What should exist that absolutely shouldn’t?</h1>
              <div className="chips">
                {IDEAS.slice(0, 3).map((i) => <button key={i} type="button" onClick={() => save({ idea: i })}>{i}</button>)}
              </div>
              <label className="create__field">
                <span>Your idea</span>
                <textarea rows={4} maxLength={400} value={s.idea ?? ""} onChange={(e) => save({ idea: e.target.value })} placeholder="An animal fused with an everyday object, doing a very ordinary job badly" />
              </label>
              <div className="actions">
                <button type="button" className="primary" onClick={writeCharacter} disabled={busy !== ""}>{busy === "character" ? "Writing…" : "Bring it to life"}</button>
                <button type="button" className="ghost" onClick={() => save({ idea: IDEAS[Math.floor(Math.random() * IDEAS.length)] })}>Surprise me</button>
              </div>
              <p className="note">Writing the character uses a small AI text model. Free for you.</p>
            </>
          )}

          {step >= 2 && step <= 4 && c && (
            <>
              <p className="kicker">{c.fusion}</p>
              <label className="create__field"><span>Name</span><input value={c.name} maxLength={32} onChange={(e) => edit("name", e.target.value)} disabled={step === 4} /></label>
              <label className="create__field"><span>Ticker</span><input value={c.ticker} onChange={(e) => edit("ticker", e.target.value)} disabled={step === 4} /></label>
              <label className="create__field"><span>Story</span><textarea rows={3} maxLength={300} value={c.bio} onChange={(e) => edit("bio", e.target.value)} disabled={step === 4} /></label>
              <dl className="facts">
                <div><dt>Job</dt><dd>{c.occupation}</dd></div>
                <div><dt>Voice</dt><dd>{c.voice}</dd></div>
                <div><dt>Weakness</dt><dd>{c.weakness}</dd></div>
                <div><dt>Home</dt><dd>{c.home}</dd></div>
              </dl>
            </>
          )}

          {step === 2 && (
            <div className="actions">
              <button type="button" className="primary" onClick={makePortrait} disabled={busy !== ""}>{busy === "portrait" ? "Rendering…" : "Generate portrait"}</button>
              <button type="button" className="ghost" onClick={writeCharacter} disabled={busy !== ""}>Rewrite character</button>
              <p className="note">One photoreal image, made with an AI image model. Up to 3 tries per draft.</p>
            </div>
          )}

          {step === 3 && (
            <>
              <div className="actions">
                <button type="button" className="ghost" onClick={makePortrait} disabled={busy !== "" || (s.imagesLeft ?? 0) <= 0}>
                  {busy === "portrait" ? "Rendering…" : `Try another look (${s.imagesLeft ?? 0} left)`}
                </button>
              </div>
              <div className="launchbox">
                <h2>Launch {c ? `$${c.ticker}` : ""} on pump.fun</h2>
                {!pair && <p className="note">Checking the pair…</p>}
                {pair && !pair.launchesEnabled && (pair.waitingForMainCoin ? (
                  <p className="note">Launching opens the moment the main coin (<span className="mono" title={pair.mint}>{pairLabel}</span>) is live on pump.fun. Your slop is saved here, so come back and launch it then.</p>
                ) : (
                  <p className="note">Launching is off right now{pair.error ? ` (${pair.error})` : ""}.</p>
                ))}
                {pair?.launchesEnabled && (
                  <>
                    <p className="note">Paired to <span className="mono" title={pair.mint}>{pairLabel}</span> instead of SOL. Your wallet creates the coin and pays the Solana network fees. Creator fees go to you, paid in the paired coin.</p>
                    {!wallet ? (
                      wallets.length ? (
                        <div className="actions">{wallets.map((w) => <button key={w.id} type="button" className="primary" onClick={() => connect(w)}>Connect {w.name}</button>)}</div>
                      ) : (
                        <p className="note">No Solana wallet found in this browser. Install Phantom, Solflare or Backpack, then reload.</p>
                      )
                    ) : (
                      <div className="actions">
                        <span className="mono small">Connected {wallet.address.slice(0, 4)}…{wallet.address.slice(-4)}</span>
                        <button type="button" className="primary" onClick={prepare} disabled={busy !== ""}>{busy === "prepare" ? "Preparing…" : "Review launch"}</button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}

          {step === 4 && review && (
            <div className="launchbox">
              <h2>Check before you sign</h2>
              <table className="review">
                <tbody>
                  <tr><th>Network</th><td>Solana {review.review.network}</td></tr>
                  <tr><th>Action</th><td>Create coin via {review.review.program}</td></tr>
                  <tr><th>Coin</th><td>{review.review.name} (${review.review.symbol})</td></tr>
                  <tr><th>Coin address</th><td className="mono small">{review.review.mint}</td></tr>
                  <tr><th>Paired to</th><td className="mono small">{review.review.pairedTo}</td></tr>
                  <tr><th>Creator / payer</th><td className="mono small">{review.review.creator}</td></tr>
                  <tr><th>Your first buy</th><td>None</td></tr>
                  <tr><th>Fees</th><td>Network rent and fees, shown in your wallet before you approve (priority fee about {review.review.priorityFeeSol.toFixed(6)} SOL). Slopworld takes no fee.</td></tr>
                  <tr><th>Dry run</th><td>Passed{review.review.computeUnits ? ` (${review.review.computeUnits.toLocaleString()} compute units)` : ""}</td></tr>
                </tbody>
              </table>
              <p className="warn">{review.review.irreversible}</p>
              <div className="actions">
                <button type="button" className="primary" onClick={signAndLaunch} disabled={busy !== ""}>
                  {busy === "sign" ? "Approve in your wallet…" : busy === "send" ? "Sending…" : busy === "confirm" ? "Confirming on Solana…" : "Sign and launch"}
                </button>
                <button type="button" className="ghost" onClick={() => setReview(null)} disabled={busy !== ""}>Back</button>
              </div>
            </div>
          )}

          {step < 5 && s.launch?.signature && !s.launch.slug && busy !== "confirm" && (
            <div className="launchbox">
              <p className="note">A launch was sent earlier and hasn’t been confirmed yet.</p>
              <button type="button" className="primary" onClick={() => confirm(s.launch!.signature!)}>Check status</button>
            </div>
          )}

          {step === 5 && s.launch && c && (
            <div className="launchbox done">
              <h1>{c.name} is alive.</h1>
              <p>${c.ticker} is live on pump.fun, paired to <span className="mono">{pairLabel}</span>. {c.name} is walking in through The Factory road now, as a photo cutout at first. A full 3D model is being built and swaps in on its own in a few minutes.</p>
              <p className="mono small">{s.launch.mint}</p>
              <div className="actions">
                <a className="primary" href={`/?r=${s.launch.slug}`}>Find {c.name} in Slop City</a>
                <a className="ghost" href={s.launch.pumpUrl} target="_blank" rel="noreferrer">View on pump.fun</a>
                <button type="button" className="ghost" onClick={() => navigator.clipboard?.writeText(s.launch!.mint).catch(() => {})}>Copy CA</button>
              </div>
              <button type="button" className="linkbtn" onClick={reset}>Make another slop</button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
