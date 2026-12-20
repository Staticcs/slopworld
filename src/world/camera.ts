// Pure camera math: world ↔ screen, clamped pan/zoom. No Pixi here so it can be unit tested.
import { WORLD } from "./map";

export class Camera {
  x = WORLD.w / 2; // world point at the screen centre
  y = WORLD.h / 2;
  zoom = 1;
  minZoom = 0.3;
  maxZoom = 2.2;
  vw = 1;
  vh = 1;
  /** Keep a little of the planet limb visible but never show beyond the painted canvas. */
  bounds = { x0: 0, y0: 0, x1: WORLD.w, y1: WORLD.h };

  resize(vw: number, vh: number) {
    this.vw = Math.max(1, vw);
    this.vh = Math.max(1, vh);
    // the whole world must at least cover the viewport
    this.minZoom = Math.max(this.vw / (this.bounds.x1 - this.bounds.x0), this.vh / (this.bounds.y1 - this.bounds.y0));
    this.clamp();
  }

  clamp() {
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom));
    const hw = this.vw / 2 / this.zoom, hh = this.vh / 2 / this.zoom;
    this.x = Math.max(this.bounds.x0 + hw, Math.min(this.bounds.x1 - hw, this.x));
    this.y = Math.max(this.bounds.y0 + hh, Math.min(this.bounds.y1 - hh, this.y));
  }

  toScreen(wx: number, wy: number) {
    return { x: (wx - this.x) * this.zoom + this.vw / 2, y: (wy - this.y) * this.zoom + this.vh / 2 };
  }

  toWorld(sx: number, sy: number) {
    return { x: (sx - this.vw / 2) / this.zoom + this.x, y: (sy - this.vh / 2) / this.zoom + this.y };
  }

  panBy(dsx: number, dsy: number) {
    this.x -= dsx / this.zoom;
    this.y -= dsy / this.zoom;
    this.clamp();
  }

  /** Zoom keeping the world point under (sx, sy) fixed. */
  zoomAt(factor: number, sx: number, sy: number) {
    const before = this.toWorld(sx, sy);
    this.zoom *= factor;
    this.clamp();
    const after = this.toWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  viewRect(pad = 0) {
    const hw = this.vw / 2 / this.zoom + pad, hh = this.vh / 2 / this.zoom + pad;
    return { x0: this.x - hw, y0: this.y - hh, x1: this.x + hw, y1: this.y + hh };
  }
}
