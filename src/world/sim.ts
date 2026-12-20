// Client-side motion between events. In production the server owns canonical events (Stage 5);
// the client only interpolates movement and plays recorded scenes. In demo mode this file also
// plays the seeded "Sugar Cube Incident" replay and light ambient chatter.
import { NAV, PATH_W, LANE_MARGIN, route, nearestNode, type Vec } from "./map";
import { RESIDENTS, byId, type ResidentDef } from "./residents";
import { SUGAR_CUBE_SCRIPT, type Step } from "./vignette";

export type Actor = {
  key: string; // unique (stress clones share a def)
  def: ResidentDef;
  x: number;
  y: number;
  dir: 1 | -1;
  moving: boolean;
  speed: number;
  routeNodes: number[];
  ri: number;
  lane: number;
  idleUntil: number;
  script: { x: number; y: number; speed: number } | null;
  scripted: boolean;
  carrying: boolean;
  react: { kind: "surprise" | "shake" | "hop"; until: number } | null;
  thought: string;
  meetCooldown: number;
  stress: boolean;
  phase: number; // animation phase offset
  waited?: number;
};

export type Bubble = { key: string; actor: string; text: string; until: number; prio: number };
export type FeedItem = { id: string; t: number; text: string; incident?: string; actors: string[] };
export type Prop = { id: string; x: number; y: number; kind: "sugar-cube" };

export const MAX_BUBBLES = 3;
/** Where the seeded replay plays out; ambient residents keep clear while it runs. */
export const STAGE = { x: 1420, y: 1235, r: 300 };

/** Small deterministic PRNG so the demo plays the same way for every visitor. */
export function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const AMBIENT_START: Record<string, Vec> = {
  shrimplift: { x: 860, y: 1170 },
  toastcat: { x: 1585, y: 1232 },
  goosegt: { x: 2120, y: 1286 },
  frogburger: { x: 1760, y: 1440 },
  bananaffe: { x: 1640, y: 760 },
  hippo: { x: 1880, y: 1120 },
  discopus: { x: 1790, y: 1050 },
  cow: { x: 1150, y: 1790 },
};

export class Sim {
  time = 0;
  actors: Actor[] = [];
  bubbles: Bubble[] = [];
  feed: FeedItem[] = [];
  props: Prop[] = [];
  rand: () => number;
  private script: { steps: Step[]; t0: number; i: number } | null = null;
  private feedSeq = 0;
  onFeed?: (f: FeedItem) => void;
  onScriptEnd?: () => void;

  constructor(opts: { seed?: number; stress?: number } = {}) {
    this.rand = mulberry32(opts.seed ?? 20261220);
    const base = opts.stress && opts.stress < RESIDENTS.length ? RESIDENTS.slice(0, opts.stress) : RESIDENTS;
    for (const def of base) this.spawn(def, AMBIENT_START[def.id] ?? NAV[0], def.id, false);
    const extra = Math.max(0, (opts.stress ?? 0) - RESIDENTS.length);
    for (let i = 0; i < extra; i++) {
      const def = RESIDENTS[i % RESIDENTS.length];
      const n = NAV[Math.floor(this.rand() * NAV.length)];
      this.spawn(def, n, `${def.id}#${i}`, true);
    }
  }

  spawn(def: ResidentDef, at: Vec, key: string, stress: boolean) {
    const L = PATH_W / 2 - LANE_MARGIN;
    this.actors.push({
      key, def, x: at.x, y: at.y, dir: 1, moving: false, speed: def.speed,
      routeNodes: [], ri: 0, lane: (this.rand() * 2 - 1) * L * 0.8,
      idleUntil: this.rand() * 3, script: null, scripted: false, carrying: false, react: null,
      thought: def.thought, meetCooldown: 6 + this.rand() * 10, stress, phase: this.rand() * 10,
    });
  }

  get(key: string) {
    return this.actors.find((a) => a.key === key);
  }

  say(actor: string, text: string, dur = 3.6, prio = 1) {
    const a = this.get(actor);
    if (a) a.thought = text.length < 70 ? text : a.thought;
    this.bubbles = this.bubbles.filter((b) => b.actor !== actor);
    if (this.bubbles.length >= MAX_BUBBLES) {
      const low = this.bubbles.filter((b) => b.prio < prio).sort((p, q) => p.until - q.until)[0];
      if (!low) return false;
      this.bubbles = this.bubbles.filter((b) => b !== low);
    }
    this.bubbles.push({ key: `${actor}:${this.time.toFixed(2)}`, actor, text, until: this.time + dur, prio });
    return true;
  }

  pushFeed(text: string, actors: string[], incident?: string) {
    const f: FeedItem = { id: `f${++this.feedSeq}`, t: this.time, text, incident, actors };
    this.feed = [f, ...this.feed].slice(0, 30);
    this.onFeed?.(f);
  }

  /** Start (or restart) the seeded replay. Actors are walked to their marks rather than teleported if already placed. */
  playScript(steps: Step[] = SUGAR_CUBE_SCRIPT, reset = true) {
    if (reset) {
      for (const [id, p] of Object.entries(AMBIENT_START)) {
        const a = this.get(id);
        if (a && ["shrimplift", "toastcat", "goosegt"].includes(id)) {
          a.x = p.x; a.y = p.y; a.routeNodes = []; a.moving = false;
        }
      }
      this.props = this.props.filter((p) => p.id !== "cube-delivered");
    }
    for (const id of ["shrimplift", "toastcat", "goosegt"]) {
      const a = this.get(id);
      if (a) { a.scripted = true; a.script = null; a.routeNodes = []; }
    }
    this.script = { steps, t0: this.time, i: 0 };
    for (const a of this.actors) {
      if (a.scripted || Math.hypot(a.x - STAGE.x, a.y - STAGE.y) > STAGE.r) continue;
      a.routeNodes = []; a.idleUntil = 0; // re-plans immediately, away from the stage
    }
  }

  get scriptRunning() {
    return !!this.script;
  }

  private runStep(s: Step) {
    const a = s.actor ? this.get(s.actor) : undefined;
    switch (s.kind) {
      case "move":
        if (a) {
          const d = Math.hypot(s.x - a.x, s.y - a.y);
          a.script = { x: s.x, y: s.y, speed: Math.max(10, d / Math.max(0.2, s.arrive - (this.time - this.script!.t0))) };
        }
        break;
      case "say":
        if (s.actor) this.say(s.actor, s.text, s.dur ?? 3.8, 2);
        break;
      case "react":
        if (a) a.react = { kind: s.react, until: this.time + 0.9 };
        break;
      case "face":
        if (a) a.dir = s.dir;
        break;
      case "carry":
        if (a) a.carrying = s.on;
        if (!s.on && s.drop) this.props.push({ id: "cube-delivered", x: s.drop.x, y: s.drop.y, kind: "sugar-cube" });
        break;
      case "feed":
        this.pushFeed(s.text, s.actors ?? [], s.incident);
        break;
      case "end":
        for (const id of ["shrimplift", "toastcat", "goosegt"]) {
          const x = this.get(id);
          if (x) { x.scripted = false; x.script = null; x.idleUntil = this.time + 4 + this.rand() * 4; }
        }
        this.script = null;
        this.onScriptEnd?.();
        break;
    }
  }

  update(dtRaw: number) {
    // fixed sub-steps: narrative time never depends on frame rate
    let dt = Math.min(0.25, Math.max(0, dtRaw));
    while (dt > 0) {
      const h = Math.min(dt, 1 / 30);
      this.step(h);
      dt -= h;
    }
  }

  private step(dt: number) {
    this.time += dt;
    if (this.script) {
      const st = this.script;
      while (st.i < st.steps.length && st.steps[st.i].t <= this.time - st.t0) {
        this.runStep(st.steps[st.i]);
        if (!this.script) break;
        st.i++;
      }
    }
    this.bubbles = this.bubbles.filter((b) => b.until > this.time);
    for (const a of this.actors) {
      if (a.react && a.react.until < this.time) a.react = null;
      if (a.scripted) this.moveScripted(a, dt);
      else this.moveAmbient(a, dt);
    }
    this.ambientChatter(dt);
  }

  private moveTowards(a: Actor, tx: number, ty: number, speed: number, dt: number) {
    const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
    const stepLen = speed * dt;
    if (Math.abs(dx) > 2) a.dir = dx > 0 ? 1 : -1;
    if (d <= stepLen) {
      a.x = tx; a.y = ty;
      return true;
    }
    a.x += (dx / d) * stepLen;
    a.y += (dy / d) * stepLen;
    return false;
  }

  private moveScripted(a: Actor, dt: number) {
    if (!a.script) { a.moving = false; return; }
    a.moving = true;
    if (this.moveTowards(a, a.script.x, a.script.y, a.script.speed, dt)) {
      a.script = null;
      a.moving = false;
    }
  }

  private moveAmbient(a: Actor, dt: number) {
    if (a.routeNodes.length === 0) {
      a.moving = false;
      if (this.time < a.idleUntil) return;
      // pick a destination a few hops away; the cow and slow residents stay local
      const from = nearestNode(a);
      const hops = a.def.id === "cow" ? 2 : 3 + Math.floor(this.rand() * 5);
      let to = from;
      for (let tries = 0; tries < 6; tries++) {
        to = from;
        for (let i = 0; i < hops; i++) {
          const e = NAV[to].edges;
          to = e[Math.floor(this.rand() * e.length)];
        }
        // keep clear of the replay's stage while a scene is playing
        if (!this.script || Math.hypot(NAV[to].x - STAGE.x, NAV[to].y - STAGE.y) > STAGE.r) break;
      }
      a.routeNodes = route(from, to);
      a.ri = 0;
      return;
    }
    a.moving = true;
    const n = NAV[a.routeNodes[a.ri]];
    // lateral lane offset perpendicular to travel, so residents share paths without stacking
    const prev = a.ri > 0 ? NAV[a.routeNodes[a.ri - 1]] : { x: a.x, y: a.y };
    let nx = -(n.y - prev.y), ny = n.x - prev.x;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    const onPlaza = n.tag === "plaza";
    const tx = n.x + (onPlaza ? 0 : nx * a.lane), ty = n.y + (onPlaza ? 0 : ny * a.lane);
    // give way: wait if someone is standing in the next stretch of path
    const dxn = tx - a.x, dyn = ty - a.y, dl = Math.hypot(dxn, dyn) || 1;
    const blocked = this.actors.some((o) => {
      if (o === a) return false;
      const ox = o.x - a.x, oy = o.y - a.y;
      const ahead = (ox * dxn + oy * dyn) / dl;
      const side = Math.abs((ox * dyn - oy * dxn) / dl);
      return ahead > 0 && ahead < 120 && side < 70 && (o.scripted || !o.moving || o.key < a.key);
    });
    if (blocked) {
      a.moving = false;
      a.waited = (a.waited ?? 0) + dt;
      if (a.waited > 2.5) { a.routeNodes = []; a.waited = 0; a.idleUntil = this.time + 0.5; a.lane = -a.lane; }
      return;
    }
    a.waited = 0;
    if (this.moveTowards(a, tx, ty, a.speed, dt)) {
      a.ri++;
      if (a.ri >= a.routeNodes.length) {
        a.routeNodes = [];
        a.moving = false;
        a.idleUntil = this.time + 2 + this.rand() * 6;
        if (this.rand() < 0.35) this.say(a.key, a.def.idleLines[Math.floor(this.rand() * a.def.idleLines.length)], 3.2, 0);
      }
    }
  }

  private ambientChatter(dt: number) {
    for (const a of this.actors) a.meetCooldown -= dt;
    if (this.actors.length > 40) return; // stress runs skip chatter so bubbles stay capped and cheap
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.scripted || a.meetCooldown > 0) continue;
      for (let j = 0; j < this.actors.length; j++) {
        const b = this.actors[j];
        if (i === j || b.scripted || b.meetCooldown > 0) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) > 170) continue;
        const rel = a.def.relationships.find((r) => r.with === b.def.id);
        const other = b.def.name;
        const line = rel
          ? rel.kind === "rival" ? `${other}. Of course it's you.`
          : rel.kind === "friend" ? `${other}! Looking reflective.`
          : rel.kind === "wary" ? `Keep your distance, ${other}.`
          : `Usual order, ${other}?`
          : `Morning, ${other}.`;
        if (this.say(a.key, line, 3, 0)) {
          a.meetCooldown = 25 + this.rand() * 20;
          b.meetCooldown = 8;
          b.dir = a.x > b.x ? 1 : -1;
        }
        return;
      }
    }
  }
}

export function relName(id: string) {
  return byId(id)?.name ?? id;
}
