// Walkable geometry and navigation for the Slop City plaza.
// Source data (walk.json) is exported by scripts/art/ground.py alongside the ground painting,
// so the paths always match the pixels. Positions are world coordinates (1 unit = 1 ground pixel).
import walk from "./walk.json";

export type Vec = { x: number; y: number };

export const WORLD = { w: walk.world.w, h: walk.world.h };
export const PLAZA = walk.plaza;
export const PATH_W = walk.pathWidth;
export const BRIDGE = walk.bridge;
export const BRIDGE_RAIL = walk.bridgeRail;
export const WATERFALL = walk.waterfall;
export const PADS = walk.pads as unknown as [number, number, number][];
export const PATHS = walk.paths as unknown as Record<string, [number, number][]>;

/** Lanes stay this far inside the painted path edge so feet never touch grass. */
export const LANE_MARGIN = 46;

export function distToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** True if a foot position is on paving, a path or the bridge deck. */
export function isWalkable(p: Vec, margin = 0): boolean {
  if (Math.hypot(p.x - PLAZA.x, p.y - PLAZA.y) <= PLAZA.r - margin) return true;
  for (const pts of Object.values(PATHS)) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = { x: pts[i][0], y: pts[i][1] }, b = { x: pts[i + 1][0], y: pts[i + 1][1] };
      if (distToSegment(p, a, b) <= PATH_W / 2 - margin) return true;
    }
  }
  return false;
}

// ---------- nav graph ----------
export type NavNode = { id: number; x: number; y: number; edges: number[]; tag?: string };

function buildGraph(): NavNode[] {
  const nodes: NavNode[] = [];
  const add = (x: number, y: number, tag?: string) => {
    nodes.push({ id: nodes.length, x, y, edges: [], tag });
    return nodes.length - 1;
  };
  const link = (a: number, b: number) => {
    nodes[a].edges.push(b);
    nodes[b].edges.push(a);
  };
  const hub = add(PLAZA.x, PLAZA.y, "plaza");
  // a ring of plaza nodes so residents can mill about the square
  const ring: number[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    ring.push(add(PLAZA.x + Math.cos(a) * PLAZA.r * 0.62, PLAZA.y + Math.sin(a) * PLAZA.r * 0.62, "plaza"));
  }
  ring.forEach((n, k) => {
    link(n, ring[(k + 1) % ring.length]);
    link(n, hub);
  });
  for (const [name, pts] of Object.entries(PATHS)) {
    let prev = -1;
    pts.forEach(([x, y], i) => {
      // keep the outermost node inside the map so nobody walks off the canvas edge
      const cx = Math.max(60, Math.min(WORLD.w - 60, x));
      const cy = Math.max(60, Math.min(WORLD.h - 60, y));
      const n = add(cx, cy, i === pts.length - 1 ? `edge:${name}` : name);
      if (prev >= 0) link(prev, n);
      else {
        // join the path mouth to the nearest ring node
        let best = ring[0], bd = Infinity;
        for (const r of ring) {
          const d = Math.hypot(nodes[r].x - cx, nodes[r].y - cy);
          if (d < bd) { bd = d; best = r; }
        }
        link(best, n);
      }
      prev = n;
    });
  }
  return nodes;
}

export const NAV = buildGraph();

/** Breadth-first route between nav nodes (graph is small and unweighted enough). */
export function route(from: number, to: number): number[] {
  if (from === to) return [from];
  const prev = new Map<number, number>([[from, -1]]);
  const q = [from];
  while (q.length) {
    const n = q.shift()!;
    for (const e of NAV[n].edges) {
      if (prev.has(e)) continue;
      prev.set(e, n);
      if (e === to) {
        const out = [to];
        let c = n;
        while (c !== -1) { out.unshift(c); c = prev.get(c)!; }
        return out;
      }
      q.push(e);
    }
  }
  return [from];
}

export function nearestNode(p: Vec): number {
  let best = 0, bd = Infinity;
  for (const n of NAV) {
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bd) { bd = d; best = n.id; }
  }
  return best;
}
