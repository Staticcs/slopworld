// PixiJS renderer for the world. Layers (bottom → top):
//   ground tiles → fx (waterfall, glints) → shadows → actors (depth-sorted by foot y, includes foreground
//   occluders like the bridge rail) → selection ring → debug overlay. Speech bubbles are HTML, positioned per frame.
import { Application, Container, Graphics, ImageSource, Sprite, Texture } from "pixi.js";
import { Camera } from "./camera";
import { BRIDGE_RAIL, NAV, PADS, PATHS, PATH_W, PLAZA, WATERFALL, WORLD } from "./map";
import { metaFor, type ResidentDef } from "./residents";
import { Sim, type Actor, type FeedItem } from "./sim";
import { ASSETS } from "./assets";

export type EngineEvents = {
  onSelect?: (key: string | null) => void;
  onFollow?: (following: boolean) => void;
  onFeed?: (f: FeedItem) => void;
  onReady?: () => void;
  onScriptEnd?: () => void;
};

type ActorView = {
  actor: Actor;
  root: Container; // positioned at the foot
  body: Container; // bob/flip/sway
  sprite: Sprite;
  shadow: Sprite;
  cube?: Sprite;
  faces: 1 | -1;
  flip: number; // current scale.x sign, tweened
  hBase: number;
};

// sprite's natural facing in the source art (used to flip toward travel direction)
const FACES: Record<string, 1 | -1> = {
  shrimplift: 1, toastcat: 1, goosegt: -1, frogburger: 1, bananaffe: -1, hippo: 1, discopus: 1, cow: -1,
};
// where the forklift tines are, as a fraction of the sprite (for the carried sugar cube)
const TINES = { x: 0.86, y: 0.86 };

async function loadTexture(url: string, mip = true): Promise<Texture> {
  const img = new Image();
  img.decoding = "async";
  if (/^https?:/.test(url) && !url.startsWith(window.location.origin)) img.crossOrigin = "anonymous"; // WebGL needs CORS for storage URLs
  img.src = url;
  await img.decode();
  return new Texture({ source: new ImageSource({ resource: img, autoGenerateMipmaps: mip, scaleMode: "linear" }) });
}

function radialTexture(size: number, inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return Texture.from(c);
}

export class WorldEngine {
  app = new Application();
  cam = new Camera();
  sim: Sim;
  views = new Map<string, ActorView>();
  selected: string | null = null;
  following = false;
  /** Screen px to lift a followed subject (keeps it above the phone profile sheet). */
  followOffset = 0;
  /** Screen px to shift a followed subject left (keeps it clear of the desktop profile panel). */
  followOffsetX = 0;
  reducedMotion = false;
  debug = false;
  private host!: HTMLElement;
  private overlay!: HTMLElement;
  private world = new Container();
  private fx = new Container();
  private shadows = new Container();
  private actors = new Container();
  private ring = new Graphics();
  private debugG = new Graphics();
  private propSprites = new Map<string, Sprite>();
  private cubeTex!: Texture;
  private glintTex!: Texture;
  private particles: { s: Sprite; vx: number; vy: number; life: number; max: number }[] = [];
  private bubbleEls = new Map<string, HTMLDivElement>();
  private pointers = new Map<number, { x: number; y: number }>();
  private dragDist = 0;
  private pinchStart: { d: number; zoom: number } | null = null;
  private destroyed = false;
  private ready = false;
  private frames = 0;
  private fpsT = 0;
  private cleanup: (() => void)[] = [];
  stats = { fps: 0, actors: 0, drawn: 0, bubbles: 0 };

  constructor(private ev: EngineEvents = {}, opts: { stress?: number; seed?: number } = {}) {
    this.sim = new Sim({ stress: opts.stress, seed: opts.seed });
    this.sim.onFeed = (f) => this.ev.onFeed?.(f);
    this.sim.onScriptEnd = () => this.ev.onScriptEnd?.();
  }

  async mount(host: HTMLElement, overlay: HTMLElement) {
    this.host = host;
    this.overlay = overlay;
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    await this.app.init({
      resizeTo: host,
      background: "#05070f",
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: "webgl",
    });
    if (this.destroyed) { this.app.destroy(); return; }
    host.appendChild(this.app.canvas);
    this.app.canvas.setAttribute("aria-hidden", "true");
    this.app.stage.addChild(this.world);
    this.world.addChild(this.fx, this.shadows, this.actors, this.ring, this.debugG);
    this.actors.sortableChildren = true;

    // ground (2×2 tiles keep each texture ≤ 2048 px for older phones)
    const { w: tw, h: th } = ASSETS.groundTile;
    const groundTex = await Promise.all(ASSETS.ground.flat().map((u) => loadTexture(u)));
    const ground = new Container();
    ASSETS.ground.forEach((row, j) => row.forEach((_, i) => {
      const s = new Sprite(groundTex[j * 2 + i]);
      s.position.set(i * tw, j * th);
      s.width = tw + 1; s.height = th + 1; // 1px overlap hides seams
      ground.addChild(s);
    }));
    this.world.addChildAt(ground, 0);

    this.cubeTex = await loadTexture(ASSETS.sugarCube);
    this.glintTex = radialTexture(32, "rgba(255,240,245,1)", "rgba(255,200,220,0)");
    const shadowTex = radialTexture(64, "rgba(10,6,4,0.55)", "rgba(10,6,4,0)");

    // bridge front rail: a foreground occluder sorted by its own foot line
    const rail = new Sprite(await loadTexture(ASSETS.bridgeRail));
    rail.position.set(BRIDGE_RAIL.x, BRIDGE_RAIL.y);
    rail.zIndex = BRIDGE_RAIL.footY;
    this.actors.addChild(rail);

    // residents
    for (const a of this.sim.actors) await this.addView(a, shadowTex);
    this.shadowTex = shadowTex;

    this.bindInput();
    const resize = () => {
      this.cam.resize(this.host.clientWidth, this.host.clientHeight);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    this.cleanup.push(() => ro.disconnect());
    resize();
    this.home(true);

    this.app.ticker.add((t) => this.tick(t.deltaMS / 1000));
    this.ready = true;
    this.ev.onReady?.();
  }


  private texCache = new Map<string, Promise<Texture>>();
  private shadowTex!: Texture;

  private tex(url: string) {
    if (!this.texCache.has(url)) this.texCache.set(url, loadTexture(url));
    return this.texCache.get(url)!;
  }

  private async addView(a: Actor, shadowTex: Texture) {
    const key = a.def.sprite;
    const meta = metaFor(a.def);
    const sprite = new Sprite(await this.tex(a.def.spriteUrl ?? ASSETS.resident(key)));
    sprite.anchor.set(meta.anchor[0], meta.anchor[1]);
    const scale = a.def.heightWorld / meta.h;
    sprite.scale.set(scale);
    const body = new Container();
    body.addChild(sprite);
    const root = new Container();
    root.addChild(body);
    const shadow = new Sprite(shadowTex);
    shadow.anchor.set(0.5);
    this.shadows.addChild(shadow);
    this.actors.addChild(root);
    const faces = FACES[key] ?? 1;
    const v: ActorView = { actor: a, root, body, sprite, shadow, faces, flip: faces, hBase: a.def.heightWorld };
    if (key === "shrimplift") {
      const cube = new Sprite(this.cubeTex);
      cube.anchor.set(0.5, 1);
      cube.scale.set(0.34);
      cube.visible = false;
      body.addChild(cube);
      cube.position.set((TINES.x - meta.anchor[0]) * meta.w * scale, (TINES.y - meta.anchor[1]) * meta.h * scale);
      v.cube = cube;
    }
    this.views.set(a.key, v);
  }

  /** Launched residents arrive through The Factory road (west edge) and wander in. */
  async addResidents(defs: ResidentDef[]) {
    if (!this.ready) return;
    const gate = NAV.find((n) => n.tag === "edge:west") ?? NAV[0];
    for (const def of defs) {
      if (this.views.has(def.id)) continue;
      this.sim.spawn(def, { x: gate.x + 40, y: gate.y }, def.id, false);
      const a = this.sim.get(def.id)!;
      a.idleUntil = this.sim.time + Math.random() * 2;
      try {
        await this.addView(a, this.shadowTex);
      } catch {
        this.sim.actors = this.sim.actors.filter((x) => x !== a); // broken image URL: skip, never crash the world
      }
    }
  }

  // ---------- camera ----------
  /** Opening shot: frame the plaza and the west road where the replay happens. */
  home(instant = false) {
    const vw = this.cam.vw;
    const target = vw < 640 ? { x: 1240, y: 1180, zoom: 0.5 } : vw < 1100 ? { x: 1540, y: 1170, zoom: 0.82 } : { x: 1600, y: 1170, zoom: 1.05 };
    this.setFollow(false);
    if (instant || this.reducedMotion) {
      this.cam.x = target.x; this.cam.y = target.y; this.cam.zoom = target.zoom; this.cam.clamp();
    } else this.flyTo = target;
  }
  private flyTo: { x: number; y: number; zoom: number } | null = null;

  zoomBy(f: number) {
    this.cam.zoomAt(f, this.cam.vw / 2, this.cam.vh / 2);
  }

  select(key: string | null, follow = true) {
    this.selected = key && this.views.has(key) ? key : null;
    this.ev.onSelect?.(this.selected);
    if (this.selected && follow) this.setFollow(true);
    if (!this.selected) this.setFollow(false);
  }

  setFollow(on: boolean) {
    const next = on && !!this.selected;
    if (next !== this.following) {
      this.following = next;
      this.ev.onFollow?.(next);
    }
    if (next) this.flyTo = null;
  }

  replay() {
    this.sim.playScript();
  }

  // ---------- input ----------
  private bindInput() {
    const el = this.app.canvas as HTMLCanvasElement;
    el.style.touchAction = "none";
    const local = (e: PointerEvent | WheelEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, local(e));
      this.dragDist = 0;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinchStart = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.cam.zoom };
      }
    };
    const move = (e: PointerEvent) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) {
        el.style.cursor = this.hit(local(e)) ? "pointer" : "grab";
        return;
      }
      const p = local(e);
      this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 1) {
        const dx = p.x - prev.x, dy = p.y - prev.y;
        this.dragDist += Math.hypot(dx, dy);
        if (this.dragDist > 6) {
          this.cam.panBy(dx, dy);
          this.flyTo = null;
          if (this.following) this.setFollow(false);
          el.style.cursor = "grabbing";
        }
      } else if (this.pointers.size === 2 && this.pinchStart) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        this.cam.zoomAt((this.pinchStart.zoom * d) / this.pinchStart.d / this.cam.zoom, mid.x, mid.y);
        this.dragDist = 999;
        this.flyTo = null;
      }
    };
    const up = (e: PointerEvent) => {
      const wasTap = this.pointers.size === 1 && this.dragDist <= 6;
      const p = local(e);
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinchStart = null;
      el.style.cursor = "grab";
      if (wasTap) {
        const k = this.hit(p);
        if (k) this.select(k, true);
        else if (this.selected) this.select(null);
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      this.cam.zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
      this.flyTo = null;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    this.cleanup.push(() => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    });
  }

  /** Keyboard control, called by the focusable world wrapper. Returns true if handled. */
  key(k: string, shift = false): boolean {
    const step = shift ? 220 : 90;
    switch (k) {
      case "ArrowLeft": case "a": this.cam.panBy(step, 0); break;
      case "ArrowRight": case "d": this.cam.panBy(-step, 0); break;
      case "ArrowUp": case "w": this.cam.panBy(0, step); break;
      case "ArrowDown": case "s": this.cam.panBy(0, -step); break;
      case "+": case "=": this.zoomBy(1.2); break;
      case "-": case "_": this.zoomBy(1 / 1.2); break;
      case "0": case "Home": this.home(); return true;
      case "f": this.setFollow(!this.following); return true;
      case "g": this.debug = !this.debug; return true;
      case "Escape": this.select(null); return true;
      default: return false;
    }
    this.flyTo = null;
    if (this.following) this.setFollow(false);
    return true;
  }

  /** Topmost resident under a screen point (front-most foot y wins). */
  hit(p: { x: number; y: number }): string | null {
    const w = this.cam.toWorld(p.x, p.y);
    let best: string | null = null, by = -Infinity;
    for (const v of this.views.values()) {
      if (!v.root.visible) continue;
      const a = v.actor, meta = metaFor(a.def);
      const s = a.def.heightWorld / meta.h;
      const wpx = meta.w * s, hpx = meta.h * s;
      const x0 = a.x - meta.anchor[0] * wpx, y0 = a.y - meta.anchor[1] * hpx;
      const ix = wpx * 0.14, iy = hpx * 0.1; // ignore transparent margins
      const pad = 14 / this.cam.zoom; // generous on small screens
      if (w.x >= x0 + ix - pad && w.x <= x0 + wpx - ix + pad && w.y >= y0 + iy - pad && w.y <= y0 + hpx - iy + pad && a.y > by) {
        best = a.key; by = a.y;
      }
    }
    return best;
  }

  // ---------- frame ----------
  private tick(dt: number) {
    if (!this.ready) return;
    this.sim.update(dt);
    const t = this.sim.time;

    // camera
    if (this.following && this.selected) {
      const a = this.sim.get(this.selected)!;
      const tx = a.x + this.followOffsetX / this.cam.zoom, ty = a.y - a.def.heightWorld * 0.35 + this.followOffset / this.cam.zoom;
      const k = this.reducedMotion ? 1 : 1 - Math.pow(0.002, dt);
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
      this.cam.clamp();
    } else if (this.flyTo) {
      const k = 1 - Math.pow(0.004, dt);
      this.cam.x += (this.flyTo.x - this.cam.x) * k;
      this.cam.y += (this.flyTo.y - this.cam.y) * k;
      this.cam.zoom += (this.flyTo.zoom - this.cam.zoom) * k;
      this.cam.clamp();
      if (Math.abs(this.flyTo.x - this.cam.x) < 1 && Math.abs(this.flyTo.zoom - this.cam.zoom) < 0.002) this.flyTo = null;
    }
    this.world.scale.set(this.cam.zoom);
    this.world.position.set(this.cam.vw / 2 - this.cam.x * this.cam.zoom, this.cam.vh / 2 - this.cam.y * this.cam.zoom);

    const view = this.cam.viewRect(240);
    let drawn = 0;
    for (const v of this.views.values()) {
      const a = v.actor;
      const vis = a.x > view.x0 && a.x < view.x1 && a.y > view.y0 && a.y < view.y1 + 200;
      v.root.visible = vis;
      v.shadow.visible = vis;
      if (!vis) continue;
      drawn++;
      this.animate(v, t, dt);
    }
    this.stats.drawn = drawn;
    this.stats.actors = this.views.size;

    // delivered cube prop(s)
    for (const p of this.sim.props) {
      if (!this.propSprites.has(p.id)) {
        const s = new Sprite(this.cubeTex);
        s.anchor.set(0.5, 0.95);
        s.scale.set(0.36);
        s.position.set(p.x, p.y);
        s.zIndex = p.y;
        this.actors.addChild(s);
        this.propSprites.set(p.id, s);
      }
    }
    for (const [id, s] of this.propSprites) {
      if (!this.sim.props.find((p) => p.id === id)) { s.destroy(); this.propSprites.delete(id); }
    }

    this.drawRing(t);
    this.updateFx(dt);
    this.drawDebug();
    this.updateBubbles();

    this.frames++;
    this.fpsT += dt;
    if (this.fpsT >= 1) {
      this.stats.fps = Math.round(this.frames / this.fpsT);
      this.frames = 0;
      this.fpsT = 0;
      (window as unknown as { __slop: unknown }).__slop = { ...this.stats, time: +t.toFixed(1) };
    }
  }

  private animate(v: ActorView, t: number, dt: number) {
    const a = v.actor;
    const rm = this.reducedMotion;
    const ph = t + a.phase;
    let bob = 0, rot = 0, sx = 1, sy = 1, skew = 0, lift = 0, jx = 0;
    if (!rm) {
      switch (a.def.motion) {
        case "wheels": bob = a.moving ? Math.sin(ph * 34) * 0.7 : 0; rot = a.moving ? Math.sin(ph * 3) * 0.004 : 0; break;
        case "feet": bob = a.moving ? -Math.abs(Math.sin(ph * 9)) * 4 : 0; sy = a.moving ? 1 - Math.abs(Math.sin(ph * 9)) * 0.025 : 1 + Math.sin(ph * 2) * 0.008; break;
        case "hover": lift = 26 + Math.sin(ph * 2.2) * 7; rot = Math.sin(ph * 1.3) * 0.03; break;
        case "hop": {
          if (a.moving) { const p = (ph * 1.7) % 1; bob = -Math.sin(p * Math.PI) * 24; sy = p < 0.12 || p > 0.88 ? 0.93 : 1.03; }
          else sy = 1 + Math.sin(ph * 2.4) * 0.015;
          break;
        }
        case "shuffle": rot = Math.sin(ph * (a.moving ? 5 : 1.4)) * (a.moving ? 0.06 : 0.025); break;
        case "tentacles": skew = Math.sin(ph * 1.8) * 0.06; sy = 1 + Math.sin(ph * 1.8 + 1) * 0.025; bob = a.moving ? Math.sin(ph * 3.6) * 2 : 0; break;
      }
      if (a.react) {
        const k = (a.react.until - t) / 0.9;
        if (a.react.kind === "surprise") { bob -= Math.sin(k * Math.PI) * 22; sx = sy = 1 + Math.sin(k * Math.PI) * 0.06; }
        if (a.react.kind === "shake") jx = Math.sin(t * 60) * 5 * k;
        if (a.react.kind === "hop") bob -= Math.sin(k * Math.PI) * 18;
      }
    }
    // turning: tween the flip so a resident visibly turns instead of snapping
    const want = a.dir * v.faces;
    v.flip += (want - v.flip) * (rm ? 1 : Math.min(1, dt * 14));
    v.root.position.set(a.x + jx, a.y);
    v.root.zIndex = a.y;
    v.body.position.set(0, bob - lift);
    v.body.rotation = rot;
    v.body.skew.set(skew, 0);
    v.body.scale.set(v.flip * sx, sy);
    if (v.cube) v.cube.visible = a.carrying;
    // shadow follows the feet; hoverers cast a smaller, softer shadow that breathes with altitude
    const meta = metaFor(a.def);
    const footShift = a.def.motion === "hover" ? 0 : 0;
    v.shadow.position.set(a.x + footShift, a.y + 2);
    const hk = a.def.motion === "hover" ? 0.55 - (lift - 26) * 0.01 : 1 + bob * 0.004;
    v.shadow.scale.set((meta.w * (a.def.heightWorld / meta.h) * 0.8 / 64) * hk, (meta.w * (a.def.heightWorld / meta.h) * 0.26 / 64) * hk);
    v.shadow.alpha = a.def.motion === "hover" ? 0.55 : 0.85;
    // disco glints
    if (!rm && a.def.id === "discopus" && Math.random() < dt * 5) {
      const s = new Sprite(this.glintTex);
      s.anchor.set(0.5);
      s.blendMode = "add";
      const r = a.def.heightWorld;
      s.position.set(a.x + (Math.random() - 0.4) * r * 0.5, a.y - r * (0.72 + Math.random() * 0.22));
      s.scale.set(0.3 + Math.random() * 0.4);
      this.fx.addChild(s);
      this.particles.push({ s, vx: 0, vy: -8, life: 0, max: 0.6 });
    }
  }

  private drawRing(t: number) {
    this.ring.clear();
    if (!this.selected) return;
    const v = this.views.get(this.selected);
    if (!v || !v.root.visible) return;
    const a = v.actor, meta = metaFor(a.def);
    const w = meta.w * (a.def.heightWorld / meta.h) * 0.55 + (this.reducedMotion ? 0 : Math.sin(t * 4) * 3);
    this.ring.ellipse(a.x, a.y + 2, w, w * 0.32).stroke({ width: 3 / this.cam.zoom + 1.5, color: 0xffa23a, alpha: 0.95 });
    this.ring.ellipse(a.x, a.y + 2, w + 8, w * 0.32 + 4).stroke({ width: 1.5, color: 0xfff1dc, alpha: 0.5 });
  }

  private updateFx(dt: number) {
    if (!this.reducedMotion && Math.random() < dt * 22) {
      // strawberry milk tumbling off the edge of the planet
      const s = new Sprite(this.glintTex);
      s.anchor.set(0.5);
      s.position.set(WATERFALL.x + (Math.random() - 0.5) * 120, WATERFALL.y - 20 + Math.random() * 30);
      s.scale.set(0.5 + Math.random() * 0.8, 1.4 + Math.random());
      s.alpha = 0.8;
      this.fx.addChild(s);
      this.particles.push({ s, vx: (Math.random() - 0.5) * 12, vy: 90 + Math.random() * 90, life: 0, max: 2.4 });
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.s.position.x += p.vx * dt;
      p.s.position.y += p.vy * dt;
      p.vy += 40 * dt;
      p.s.alpha = Math.max(0, 1 - p.life / p.max) * 0.85;
      if (p.life >= p.max) { p.s.destroy(); this.particles.splice(i, 1); }
    }
  }

  private drawDebug() {
    const g = this.debugG;
    g.clear();
    if (!this.debug) return;
    for (const pts of Object.values(PATHS)) {
      g.moveTo(pts[0][0], pts[0][1]);
      for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
      g.stroke({ width: PATH_W, color: 0x00ffaa, alpha: 0.18 });
      g.moveTo(pts[0][0], pts[0][1]);
      for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
      g.stroke({ width: 3, color: 0x00ffaa, alpha: 0.9 });
    }
    g.circle(PLAZA.x, PLAZA.y, PLAZA.r).stroke({ width: 4, color: 0x00ffaa, alpha: 0.9 });
    for (const n of NAV) {
      for (const e of n.edges) if (e > n.id) g.moveTo(n.x, n.y).lineTo(NAV[e].x, NAV[e].y);
    }
    g.stroke({ width: 2, color: 0xffffff, alpha: 0.6 });
    for (const n of NAV) g.circle(n.x, n.y, 7).fill({ color: n.tag?.startsWith("edge") ? 0xff3285 : 0xffffff });
    for (const [x, y, r] of PADS) g.circle(x, y, r).stroke({ width: 4, color: 0xffd23a, alpha: 0.8 });
    g.moveTo(BRIDGE_RAIL.x, BRIDGE_RAIL.footY).lineTo(BRIDGE_RAIL.x + 460, BRIDGE_RAIL.footY).stroke({ width: 3, color: 0xff3285 });
    for (const v of this.views.values()) {
      const a = v.actor;
      g.moveTo(a.x - 10, a.y).lineTo(a.x + 10, a.y).moveTo(a.x, a.y - 10).lineTo(a.x, a.y + 10);
    }
    g.stroke({ width: 3, color: 0xff3285 });
    g.rect(0, 0, WORLD.w, WORLD.h).stroke({ width: 6, color: 0xffd23a });
  }

  private updateBubbles() {
    const live = new Set<string>();
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const bubbles = [...this.sim.bubbles].sort((p, q) => q.prio - p.prio);
    for (const b of bubbles) {
      const v = this.views.get(b.actor);
      if (!v || !v.root.visible) continue;
      const a = v.actor;
      const top = this.cam.toScreen(a.x, a.y - a.def.heightWorld * 1.02 - (a.def.motion === "hover" ? 30 : 0));
      if (top.x < -40 || top.x > this.cam.vw + 40 || top.y < -40 || top.y > this.cam.vh + 40) continue;
      let el = this.bubbleEls.get(b.key);
      if (!el) {
        el = document.createElement("div");
        el.className = "bubble" + (b.prio >= 2 ? " bubble--scene" : "");
        el.setAttribute("role", "status");
        el.innerHTML = `<span class="bubble__who"></span><span class="bubble__text"></span>`;
        (el.firstChild as HTMLElement).textContent = a.def.name;
        (el.lastChild as HTMLElement).textContent = b.text;
        this.overlay.appendChild(el);
        this.bubbleEls.set(b.key, el);
      }
      live.add(b.key);
      const w = el.offsetWidth || 180, h = el.offsetHeight || 48;
      let x = Math.max(8, Math.min(this.cam.vw - w - 8, top.x - w / 2));
      let y = top.y - h - 10;
      // avoid collisions: nudge upward until clear
      for (let guard = 0; guard < 6; guard++) {
        const hit = placed.find((r) => x < r.x1 && x + w > r.x0 && y < r.y1 && y + h > r.y0);
        if (!hit) break;
        y = hit.y0 - h - 6;
      }
      y = Math.max(8, y);
      placed.push({ x0: x, y0: y, x1: x + w, y1: y + h });
      el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      el.style.setProperty("--tail", `${Math.round(Math.max(14, Math.min(w - 14, top.x - x)))}px`);
    }
    for (const [k, el] of this.bubbleEls) {
      if (!live.has(k)) { el.remove(); this.bubbleEls.delete(k); }
    }
    this.stats.bubbles = live.size;
  }

  destroy() {
    this.destroyed = true;
    this.cleanup.forEach((f) => f());
    for (const el of this.bubbleEls.values()) el.remove();
    if (this.ready) this.app.destroy({ removeView: true }, { children: true, texture: true });
  }
}
