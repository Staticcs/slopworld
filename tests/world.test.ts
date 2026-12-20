import { describe, expect, it } from "vitest";
import { NAV, isWalkable, route, WORLD, PLAZA } from "@/world/map";
import { Camera } from "@/world/camera";
import { Sim, MAX_BUBBLES } from "@/world/sim";
import { SUGAR_CUBE_SCRIPT } from "@/world/vignette";
import { RESIDENTS, SPRITES } from "@/world/residents";

describe("walkable map", () => {
  it("every nav node sits on paving or a path", () => {
    for (const n of NAV) expect(isWalkable(n, 0), `node ${n.id} ${n.tag}`).toBe(true);
  });
  it("every nav edge stays on walkable ground", () => {
    for (const n of NAV) for (const e of n.edges) {
      const m = NAV[e];
      for (let t = 0; t <= 1; t += 0.1) expect(isWalkable({ x: n.x + (m.x - n.x) * t, y: n.y + (m.y - n.y) * t })).toBe(true);
    }
  });
  it("graph is connected", () => {
    for (const n of NAV) expect(route(0, n.id).at(-1)).toBe(n.id);
  });
  it("grass is not walkable", () => {
    expect(isWalkable({ x: 600, y: 560 })).toBe(false); // reserved building lot
    expect(isWalkable({ x: PLAZA.x, y: PLAZA.y })).toBe(true);
  });
});

describe("seeded replay", () => {
  it("every scripted waypoint and straight-line leg is walkable", () => {
    const sim = new Sim();
    const pos: Record<string, { x: number; y: number }> = {};
    for (const a of sim.actors) pos[a.key] = { x: a.x, y: a.y };
    for (const s of SUGAR_CUBE_SCRIPT) {
      if (s.kind !== "move") continue;
      const p = pos[s.actor];
      for (let t = 0; t <= 1; t += 0.05) {
        const q = { x: p.x + (s.x - p.x) * t, y: p.y + (s.y - p.y) * t };
        expect(isWalkable(q), `${s.actor} leg at t=${t.toFixed(2)} (${q.x.toFixed(0)},${q.y.toFixed(0)})`).toBe(true);
      }
      pos[s.actor] = { x: s.x, y: s.y };
    }
  });
  it("plays deterministically and ends", () => {
    const run = () => {
      const sim = new Sim({ seed: 7 });
      sim.playScript();
      for (let i = 0; i < 30 * 40; i++) sim.update(1 / 30);
      return sim;
    };
    const a = run(), b = run();
    expect(a.scriptRunning).toBe(false);
    expect(a.actors.map((x) => [Math.round(x.x), Math.round(x.y)])).toEqual(b.actors.map((x) => [Math.round(x.x), Math.round(x.y)]));
    expect(a.feed.length).toBeGreaterThanOrEqual(5);
    expect(a.props.some((p) => p.kind === "sugar-cube")).toBe(true);
  });
  it("narrative time is independent of frame rate", () => {
    const fast = new Sim({ seed: 3 }), slow = new Sim({ seed: 3 });
    fast.playScript(); slow.playScript();
    for (let i = 0; i < 600; i++) fast.update(1 / 60);
    for (let i = 0; i < 100; i++) slow.update(1 / 10);
    expect(Math.abs(fast.time - slow.time)).toBeLessThan(1e-6);
    const s1 = fast.get("shrimplift")!, s2 = slow.get("shrimplift")!;
    expect(Math.hypot(s1.x - s2.x, s1.y - s2.y)).toBeLessThan(2);
  });
});

describe("ambient life", () => {
  it("feet stay on paths and bubbles stay capped over five simulated minutes", () => {
    const sim = new Sim({ seed: 11 });
    sim.playScript();
    for (let i = 0; i < 30 * 300; i++) {
      sim.update(1 / 30);
      expect(sim.bubbles.length).toBeLessThanOrEqual(MAX_BUBBLES);
      if (i % 15 === 0) for (const a of sim.actors) expect(isWalkable(a), `${a.key} at ${a.x.toFixed(0)},${a.y.toFixed(0)}`).toBe(true);
    }
  });
  it("200 residents simulate well inside a frame budget", () => {
    const sim = new Sim({ seed: 5, stress: 200 });
    expect(sim.actors.length).toBe(200);
    const t0 = performance.now();
    for (let i = 0; i < 600; i++) sim.update(1 / 60);
    const perFrame = (performance.now() - t0) / 600;
    expect(perFrame).toBeLessThan(4);
    for (const a of sim.actors) expect(isWalkable(a)).toBe(true);
  });
});

describe("replay staging", () => {
  it("ambient residents rarely crowd the scripted cast during the replay", () => {
    const sim = new Sim({ seed: 20261220 });
    sim.playScript();
    let crowded = 0, samples = 0;
    for (let i = 0; i < 30 * 26; i++) {
      sim.update(1 / 30);
      if (i % 10) continue;
      for (const c of sim.actors.filter((a) => a.scripted)) for (const o of sim.actors.filter((a) => !a.scripted)) {
        samples++;
        if (Math.hypot(c.x - o.x, c.y - o.y) < 90) crowded++;
      }
    }
    expect(crowded / samples).toBeLessThan(0.01);
  });
});

describe("camera", () => {
  it("never shows beyond the painted world", () => {
    const c = new Camera();
    c.resize(1440, 900);
    for (const z of [0.01, 0.5, 1, 5]) {
      c.zoom = z; c.x = -9999; c.y = 99999; c.clamp();
      const v = c.viewRect();
      expect(v.x0).toBeGreaterThanOrEqual(-1e-6);
      expect(v.y1).toBeLessThanOrEqual(WORLD.h + 1e-6);
    }
  });
  it("zooms around the cursor", () => {
    const c = new Camera();
    c.resize(1440, 900); c.zoom = 1; c.x = 1600; c.y = 1200; c.clamp();
    const before = c.toWorld(400, 300);
    c.zoomAt(1.5, 400, 300);
    const after = c.toWorld(400, 300);
    expect(Math.hypot(before.x - after.x, before.y - after.y)).toBeLessThan(0.01);
  });
  it("phone viewport also stays in bounds", () => {
    const c = new Camera();
    c.resize(390, 724);
    c.zoom = 0.05; c.clamp();
    expect(c.zoom).toBeGreaterThanOrEqual(c.minZoom);
    expect(c.viewRect().x1 - c.viewRect().x0).toBeLessThanOrEqual(WORLD.w + 1e-6);
  });
});

describe("assets", () => {
  it("every resident has sprite metadata and a foot anchor near the bottom", () => {
    for (const r of RESIDENTS) {
      const m = SPRITES[r.sprite];
      expect(m, r.id).toBeTruthy();
      expect(m.anchor[1]).toBeGreaterThan(0.9);
    }
  });
});

describe("planet projection", () => {
  it("round-trips map points and preserves distance from the crown centre", async () => {
    const { mapToUnit, unitToMap, R, CX, CY } = await import("@/world3d/projection");
    for (const [x, y] of [[1650, 1250], [860, 1170], [2470, 1282], [100, 100], [3500, 2300]]) {
      const u = mapToUnit(x, y);
      expect(Math.hypot(...u)).toBeCloseTo(1, 6);
      const [bx, by] = unitToMap(u);
      expect(bx).toBeCloseTo(x, 3);
      expect(by).toBeCloseTo(y, 3);
      const arc = Math.acos(u[1]) * R;
      expect(arc).toBeCloseTo(Math.hypot(x - CX, y - CY), 3);
    }
  });
  it("puts the plaza near the north pole and map +y toward +Z", async () => {
    const { mapToUnit } = await import("@/world3d/projection");
    const plaza = mapToUnit(1650, 1250);
    expect(plaza[1]).toBeGreaterThan(0.98);
    const south = mapToUnit(1760, 2000);
    expect(south[2]).toBeGreaterThan(0.4);
  });
});
