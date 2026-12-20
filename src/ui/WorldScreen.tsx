"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { WorldEngine } from "@/world/engine";
import type { World3DEngine, ModelInfo } from "@/world3d/engine3d";

type Engine = WorldEngine | World3DEngine;
import type { FeedItem } from "@/world/sim";
import { INCIDENTS, allResidents, addLaunched, byId, fromRow, type LaunchedRow, type ResidentDef } from "@/world/residents";
import { ASSETS } from "@/world/assets";
import { Icon } from "./Icon";

type Sheet = "peek" | "half" | "full";
// evaluated lazily: the preview entry sets this flag after module imports are hoisted
const isPreview = () => typeof window !== "undefined" && (window as unknown as { __SLOP_PREVIEW__?: boolean }).__SLOP_PREVIEW__ === true;

// Real 3D models arrive from the server as fal.ai finishes them; keep the queue moving while any are pending.
async function pollModels(eng: World3DEngine, alive: () => boolean) {
  const started = Date.now();
  let lastTick = 0;
  while (alive() && Date.now() - started < 15 * 60 * 1000) {
    try {
      const res = await fetch("/api/models", { cache: "no-store" });
      if (res.ok) {
        const { enabled, models } = (await res.json()) as { enabled: boolean; models: ModelInfo[] };
        eng.setModels(models);
        const pending = models.some((m) => m.status !== "ready" && m.status !== "failed");
        if (!enabled || !pending) return;
        if (document.visibilityState === "visible" && Date.now() - lastTick > 25000) {
          lastTick = Date.now();
          void fetch("/api/models/tick", { method: "POST" }).catch(() => {});
        }
      }
    } catch {
      /* offline: cutouts stay */
    }
    await new Promise((r) => setTimeout(r, 20000));
  }
}

export default function WorldScreen() {
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [feedOpen, setFeedOpen] = useState(() => typeof window === "undefined" || window.innerWidth > 760);
  const [replaying, setReplaying] = useState(true);
  const [listOpen, setListOpen] = useState(false);
  const [incident, setIncident] = useState<string | null>(null);
  const [thought, setThought] = useState("");
  const [sheet, setSheet] = useState<Sheet>("half");
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState("");
  const [welcome, setWelcome] = useState(false);
  const [rosterVersion, setRosterVersion] = useState(0);
  const [hint, setHint] = useState(false);
  const createProps = isPreview() ? { href: "#create", onClick: (e: React.MouseEvent) => { e.preventDefault(); setWelcome(true); } } : { href: "/create" };

  useEffect(() => {
    let alive = true;
    const params = new URLSearchParams(window.location.search);
    const stress = Number(params.get("residents") || 0) || undefined;
    (async () => {
      // the little-planet 3D world; the flat 2D map stays available with ?2d=1 or without WebGL2
      const mod3d = params.get("2d") === "1" || isPreview() ? null : await import("@/world3d/engine3d");
      const use3d = !!mod3d && mod3d.webgl2Supported();
      const Ctor = use3d ? mod3d!.World3DEngine : (await import("@/world/engine")).WorldEngine;
      if (!alive || !hostRef.current || !overlayRef.current) return;
      const eng: Engine = new Ctor(
        {
          onSelect: (k) => {
            setSelected(k);
            if (k) setHint(false);
            try {
              const url = new URL(window.location.href);
              if (k) url.searchParams.set("r", k);
              else url.searchParams.delete("r");
              window.history.replaceState(null, "", url);
            } catch {
              /* sandboxed previews may refuse URL changes; selection still works */
            }
          },
          onFollow: setFollowing,
          onFeed: (f) => setFeed((prev) => [f, ...prev].slice(0, 30)),
          onScriptEnd: () => setReplaying(false),
          onReady: () => setReady(true),
        },
        { stress },
      );
      engineRef.current = eng;
      eng.debug = params.get("debug") === "1";
      await eng.mount(hostRef.current, overlayRef.current);
      if (!alive) return;
      // launched residents (real pump.fun coins) join the demo cast
      try {
        const res = await fetch("/api/residents");
        if (res.ok) {
          const { residents } = (await res.json()) as { residents: LaunchedRow[] };
          const defs = residents.filter((x) => x.sprite_url && x.sprite_meta).map(fromRow);
          addLaunched(defs);
          await eng.addResidents(defs);
          if (alive) setRosterVersion((v) => v + 1);
        }
      } catch {
        /* demo cast still works offline */
      }
      const r = params.get("r");
      if (r) eng.select(r, true);
      eng.replay();
      setReplaying(true);
      (window as unknown as { __slopEngine: Engine }).__slopEngine = eng;
      if (use3d && !isPreview()) void pollModels(eng as World3DEngine, () => alive);
    })();
    return () => {
      alive = false;
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  // one-time hint for first-time visitors; goes away on first tap or after a while
  useEffect(() => {
    if (!ready) return;
    let seen = false;
    try { seen = localStorage.getItem("slop:hint") === "1"; } catch { /* ignore */ }
    if (seen) return;
    const show = window.setTimeout(() => setHint(true), 1200);
    const hide = window.setTimeout(() => setHint(false), 14000);
    return () => { window.clearTimeout(show); window.clearTimeout(hide); };
  }, [ready]);
  useEffect(() => {
    if (!selected) return;
    try { localStorage.setItem("slop:hint", "1"); } catch { /* ignore */ }
  }, [selected]);

  // live "current thought" for the open profile
  useEffect(() => {
    if (!selected) return;
    const id = window.setInterval(() => {
      const a = engineRef.current?.sim.get(selected);
      if (a) setThought(a.thought);
    }, 400);
    const a = engineRef.current?.sim.get(selected);
    if (a) setThought(a.thought);
    setSheet("half");
    return () => window.clearInterval(id);
  }, [selected]);

  // on phones keep the followed subject above the profile sheet
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const mobile = window.innerWidth <= 760;
    const frac = sheet === "peek" ? 0.3 : sheet === "half" ? 0.52 : 0.7;
    eng.followOffset = mobile && selected ? (window.innerHeight * frac) / 2 : 0;
    eng.followOffsetX = !mobile && selected ? 190 : 0;
  }, [selected, sheet, ready]);

  const select = useCallback((key: string | null, follow = true) => {
    engineRef.current?.select(key, follow);
    setListOpen(false);
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (engineRef.current?.key(e.key, e.shiftKey)) e.preventDefault();
  };

  const replay = () => {
    engineRef.current?.replay();
    setReplaying(true);
    setIncident(null);
    engineRef.current?.select("shrimplift", true);
  };

  const def = selected ? byId(selected.split("#")[0]) : undefined;
  const art = (d: ResidentDef) => d.spriteUrl ?? ASSETS.resident(d.sprite);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allResidents().filter((r) => !q || `${r.name} ${r.fusion} ${r.occupation} ${r.ticker ?? ""}`.toLowerCase().includes(q));
    // rosterVersion changes when launched residents arrive
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, rosterVersion]);
  const inc = incident ? INCIDENTS.find((i) => i.id === incident) : undefined;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard can be blocked; the URL bar already holds the link */
    }
  };

  return (
    <div className={`shell ${selected ? "has-panel" : ""} sheet-${sheet}`}>
      <header className="topbar">
        <a className="brand" href="/" aria-label="Slopworld home">
          <img src={ASSETS.logo} alt="" width={34} height={34} />
          <span className="brand__word">Slopworld</span>
        </a>
        <nav className="topnav" aria-label="Primary">
          <a href="/" aria-current="page">World</a>
          <button type="button" onClick={() => setListOpen(true)}>Residents</button>
          {!isPreview() && <a href="/docs">Docs</a>}
        </nav>
        <div className="topbar__right">
          <button type="button" className="iconbtn only-mobile" onClick={() => setListOpen(true)} aria-label="Search residents and events">
            <Icon name="search" />
          </button>
          <a className="cta" {...createProps}><Icon name="spark" /> Create Slop</a>
        </div>
      </header>

      <main className="stage">
        <div
          className="world"
          ref={hostRef}
          tabIndex={0}
          onKeyDown={onKey}
          role="application"
          aria-label="Slop City map. Arrow keys pan, plus and minus zoom, 0 resets, F toggles follow. Use the Residents list for a text view."
        />
        <div className="sunleak" aria-hidden="true" />
        <div className="bubbles" ref={overlayRef} aria-live="polite" />
        {!ready && <div className="loading"><img src={ASSETS.logo} alt="" width={72} height={72} /><p>Waking up Slop City…</p></div>}

        <div className="status" role="note">
          <span className="status__dot" />
          <span title="A scripted demo scene, not live activity"><b>Demo scene</b> · replay</span>
          {!replaying && <button type="button" onClick={replay}>Watch again</button>}
        </div>

        {hint && !selected && (
          <button type="button" className="hint" onClick={() => setHint(false)}>
            <b>Zoom in</b> to visit Slop City · tap a creature to follow it
          </button>
        )}

        <section className={`feed ${feedOpen ? "is-open" : ""}`} aria-label="Incident feed">
          <button type="button" className="feed__head" onClick={() => setFeedOpen((o) => !o)} aria-expanded={feedOpen}>
            <span>Slop City, just now</span>
            <Icon name={feedOpen ? "chevronDown" : "chevronUp"} />
          </button>
          {feedOpen && (
            <ol className="feed__list">
              {feed.length === 0 && <li className="feed__empty">Quiet on the plaza. Give it a second.</li>}
              {feed.slice(0, 3).map((f) => (
                <li key={f.id}>
                  <button type="button" onClick={() => (f.actors[0] ? select(f.actors[0]) : undefined)}>{f.text}</button>
                </li>
              ))}
            </ol>
          )}
          {!feedOpen && feed[0] && <p className="feed__latest">{feed[0].text}</p>}
        </section>

        <div className="controls" role="toolbar" aria-label="Map controls">
          <button type="button" onClick={() => engineRef.current?.zoomBy(1.25)} aria-label="Zoom in"><Icon name="plus" /></button>
          <button type="button" onClick={() => engineRef.current?.zoomBy(0.8)} aria-label="Zoom out"><Icon name="minus" /></button>
          <button type="button" onClick={() => engineRef.current?.home()} aria-label="Show the whole planet"><Icon name="home" /></button>
          <button
            type="button"
            className={following ? "is-on" : ""}
            disabled={!selected}
            onClick={() => engineRef.current?.setFollow(!following)}
            aria-pressed={following}
            aria-label={following ? "Stop following" : "Follow selected resident"}
          >
            <Icon name="follow" />
          </button>
        </div>

        {def && selected && (
          <aside className="panel" aria-label={`${def.name} profile`}>
            <div
              className="panel__grab"
              onPointerDown={(e) => {
                const startY = e.clientY;
                const start = sheet;
                const upH = (ev: PointerEvent) => {
                  const dy = ev.clientY - startY;
                  const order: Sheet[] = ["peek", "half", "full"];
                  let i = order.indexOf(start);
                  if (dy < -40) i = Math.min(2, i + 1);
                  if (dy > 40) i = Math.max(0, i - 1);
                  if (dy > 40 && start === "peek") select(null);
                  else setSheet(order[i]);
                  window.removeEventListener("pointerup", upH);
                };
                window.addEventListener("pointerup", upH);
              }}
              onClick={() => setSheet((s) => (s === "half" ? "full" : "half"))}
              role="button"
              tabIndex={0}
              aria-label="Resize profile sheet"
            >
              <span />
            </div>
            <button type="button" className="panel__close" onClick={() => select(null)} aria-label="Close profile"><Icon name="close" /></button>
            <div className="portrait" style={{ backgroundImage: `url(${ASSETS.portraitBackdrop})` }}>
              <img src={art(def)} alt={`${def.name}, a ${def.fusion}`} />
              <span className="tag">{def.demo ? "Demo resident · stand-in cutout" : def.ticker ? `$${def.ticker} · on pump.fun` : "Launched"}</span>
            </div>
            <div className="panel__body">
              <p className="kicker">{def.fusion}</p>
              <h2>{def.name}</h2>
              <p className="occupation">{def.occupation} · {def.home}</p>
              <figure className="thought">
                <figcaption>Thinking</figcaption>
                <blockquote>“{thought || def.thought}”</blockquote>
              </figure>
              {def.relationships.length > 0 && (
                <div className="rels">
                  <h3>Relationships</h3>
                  <ul>
                    {def.relationships.map((r) => {
                      const o = byId(r.with);
                      return (
                        <li key={r.with}>
                          <button type="button" className={`rel rel--${r.kind}`} onClick={() => select(r.with)}>
                            <img src={o ? art(o) : ""} alt="" />
                            <span>
                              <b>{o?.name}</b>
                              <small>{r.kind} · {r.note}</small>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <div className="panel__actions">
                {def.relationships.find((r) => r.incident) && (
                  <button type="button" className="btn btn--primary" onClick={() => setIncident(def.relationships.find((r) => r.incident)!.incident!)}>
                    Read the incident that started this
                  </button>
                )}
                <div className="row">
                  <button type="button" className={`btn ${following ? "btn--on" : ""}`} onClick={() => engineRef.current?.setFollow(!following)} aria-pressed={following}>
                    <Icon name="follow" /> {following ? "Following" : "Follow"}
                  </button>
                  <button type="button" className="btn" onClick={copyLink}><Icon name="link" /> {copied ? "Copied" : "Copy link"}</button>
                </div>
              </div>
              {def.tokenMint ? (
                <div className="token">
                  <h3>Coin</h3>
                  <p><b>${def.ticker}</b> on pump.fun, paired to <span className="mono" title={def.quoteMint}>{def.quoteMint?.slice(0, 4)}…{def.quoteMint?.slice(-4)}</span></p>
                  <p className="mono small" title={def.tokenMint}>{def.tokenMint}</p>
                  <div className="row">
                    <a className="btn" href={`https://pump.fun/coin/${def.tokenMint}`} target="_blank" rel="noreferrer">View on pump.fun</a>
                    <button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(def.tokenMint!).catch(() => {})}>Copy CA</button>
                  </div>
                  <p className="fineprint">Created by {def.creatorWallet?.slice(0, 4)}…{def.creatorWallet?.slice(-4)}. The character’s story never depends on the coin’s price. Not financial advice.</p>
                </div>
              ) : (
                <p className="fineprint">Demo resident. Not launched, no token, nothing here is financial.</p>
              )}
            </div>
          </aside>
        )}

        <nav className="mobilenav" aria-label="Primary mobile">
          <a href="/" aria-current="page"><Icon name="globe" /><span>World</span></a>
          <a {...createProps} className="mobilenav__create"><Icon name="spark" /><span>Create</span></a>
          <button type="button" onClick={() => setListOpen(true)}><Icon name="users" /><span>Residents</span></button>
          <a href="/docs"><Icon name="book" /><span>Docs</span></a>
        </nav>
      </main>

      {listOpen && (
        <div className="drawer" role="dialog" aria-modal="true" aria-label="Residents and events">
          <div className="drawer__inner">
            <div className="drawer__head">
              <h2>Who’s in Slop City</h2>
              <button type="button" className="iconbtn" onClick={() => setListOpen(false)} aria-label="Close"><Icon name="close" /></button>
            </div>
            <label className="search">
              <Icon name="search" />
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search residents" aria-label="Search residents" />
            </label>
            <ul className="reslist">
              {filtered.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => select(r.id)}>
                    <img src={art(r)} alt="" />
                    <span><b>{r.name}{r.ticker ? ` · $${r.ticker}` : ""}</b><small>{r.fusion} · {r.occupation}</small></span>
                    <Icon name="follow" />
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li className="feed__empty">Nobody by that name. Yet.</li>}
            </ul>
            <h3 className="drawer__sub">Recent events</h3>
            <ol className="eventlist">
              {feed.length === 0 && <li className="feed__empty">No events yet.</li>}
              {feed.map((f) => (
                <li key={f.id}>
                  <button type="button" onClick={() => (f.incident ? setIncident(f.incident) : undefined)}>
                    <time>{f.t.toFixed(0)}s</time> {f.text}
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <button type="button" className="drawer__scrim" aria-label="Close" onClick={() => setListOpen(false)} />
        </div>
      )}

      {welcome && (
        <div className="drawer drawer--center" role="dialog" aria-modal="true" aria-label="Create Slop">
          <article className="incident welcome">
            <button type="button" className="iconbtn incident__close" onClick={() => setWelcome(false)} aria-label="Close"><Icon name="close" /></button>
            <img className="welcome__banner" src={ASSETS.banner} alt="The Slopworld lineup floating over Earth" />
            <h2>What should exist that absolutely shouldn’t?</h2>
            <p className="incident__body">The creation studio (ideas, locks, the Slop Meter, portraits and launch) lives in the full app and is built in Stage 3. This preview only shows the world.</p>
            <button type="button" className="btn btn--primary" onClick={() => setWelcome(false)}>Back to Slop City</button>
          </article>
          <button type="button" className="drawer__scrim" aria-label="Close" onClick={() => setWelcome(false)} />
        </div>
      )}

      {inc && (
        <div className="drawer drawer--center" role="dialog" aria-modal="true" aria-label={inc.title}>
          <article className="incident">
            <button type="button" className="iconbtn incident__close" onClick={() => setIncident(null)} aria-label="Close"><Icon name="close" /></button>
            <p className="kicker">Fictional reporting · seeded demo</p>
            <h2>{inc.title}</h2>
            <p className="incident__place">{inc.place}</p>
            <div className="incident__cast">
              {inc.participants.map((p) => {
                const r = byId(p)!;
                return (
                  <button key={p} type="button" onClick={() => { setIncident(null); select(p); }}>
                    <img src={art(r)} alt="" />
                    <span>{r.name}</span>
                  </button>
                );
              })}
            </div>
            <p className="incident__body">{inc.body}</p>
            <button type="button" className="btn btn--primary" onClick={replay}>Replay it on the map</button>
          </article>
          <button type="button" className="drawer__scrim" aria-label="Close" onClick={() => setIncident(null)} />
        </div>
      )}
    </div>
  );
}
