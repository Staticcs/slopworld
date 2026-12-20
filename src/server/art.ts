// Image processing for generated residents (server-only):
// verify real alpha (key out a flat background if the model ignored transparency), trim, pad,
// find the foot point for the map, and compose the square coin image on the brand backdrop.
import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

export type SpriteMeta = { w: number; h: number; anchor: [number, number] };

async function rawRGBA(buf: Buffer) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** If the border is opaque, flood-fill from the edges and key out pixels close to the corner colour. */
function keyOutBackground(data: Buffer, w: number, h: number) {
  const idx = (x: number, y: number) => (y * w + x) * 4;
  let transparentEdge = 0, edge = 0;
  for (let x = 0; x < w; x += 4) for (const y of [0, h - 1]) { edge++; if (data[idx(x, y) + 3] < 20) transparentEdge++; }
  for (let y = 0; y < h; y += 4) for (const x of [0, w - 1]) { edge++; if (data[idx(x, y) + 3] < 20) transparentEdge++; }
  if (transparentEdge / edge > 0.6) return { keyed: false };
  const c = idx(2, 2);
  const ref = [data[c], data[c + 1], data[c + 2]];
  const tol = 38;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, 0, x, h - 1);
  for (let y = 0; y < h; y++) stack.push(0, y, w - 1, y);
  while (stack.length) {
    const y = stack.pop()!, x = stack.pop()!;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const p = y * w + x;
    if (seen[p]) continue;
    seen[p] = 1;
    const i = p * 4;
    const d = Math.abs(data[i] - ref[0]) + Math.abs(data[i + 1] - ref[1]) + Math.abs(data[i + 2] - ref[2]);
    if (d > tol * 3) continue;
    data[i + 3] = 0;
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }
  return { keyed: true };
}

export async function processCutout(input: Buffer): Promise<{ cutout: Buffer; meta: SpriteMeta; keyed: boolean; opaqueFraction: number }> {
  const { data, w, h } = await rawRGBA(input);
  const { keyed } = keyOutBackground(data, w, h);
  // bounding box of visible pixels
  let x0 = w, y0 = h, x1 = 0, y1 = 0, opaque = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] > 24) { opaque++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (opaque < 500) throw new Error("empty_image");
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.06);
  const left = Math.max(0, x0 - pad), top = Math.max(0, y0 - pad);
  const cw = Math.min(w, x1 + pad + 1) - left, ch = Math.min(h, y1 + pad + 1) - top;
  const trimmed = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left, top, width: cw, height: ch })
    .resize({ height: Math.min(720, ch), withoutEnlargement: true })
    .png()
    .toBuffer();
  // foot point: centroid of the lowest 6% of opaque rows
  const t = await rawRGBA(trimmed);
  let yb = 0, yt = t.h;
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) if (t.data[(y * t.w + x) * 4 + 3] > 60) { if (y > yb) yb = y; if (y < yt) yt = y; }
  const band = yb - (yb - yt) * 0.06;
  let sx = 0, n = 0;
  for (let y = Math.floor(band); y <= yb; y++) for (let x = 0; x < t.w; x++) if (t.data[(y * t.w + x) * 4 + 3] > 60) { sx += x; n++; }
  const anchor: [number, number] = [+(n ? sx / n / t.w : 0.5).toFixed(3), +(yb / t.h).toFixed(3)];
  return { cutout: trimmed, meta: { w: t.w, h: t.h, anchor }, keyed, opaqueFraction: opaque / (w * h) };
}

/** Square coin image: the creature over the logo's sun-flare corner, with a soft contact shadow. */
export async function composeTokenImage(cutout: Buffer): Promise<Buffer> {
  const S = 1000;
  const backdropPath = path.join(process.cwd(), "public/art/brand/portrait-backdrop.webp");
  const backdrop = await sharp(await fs.readFile(backdropPath)).resize(S, S, { fit: "cover" }).modulate({ brightness: 0.92 }).toBuffer();
  const subject = await sharp(cutout).resize({ width: Math.round(S * 0.8), height: Math.round(S * 0.78), fit: "inside" }).toBuffer();
  const m = await sharp(subject).metadata();
  const sw = m.width ?? 600, sh = m.height ?? 600;
  const left = Math.round((S - sw) / 2), top = Math.round(S * 0.9 - sh);
  const shadow = Buffer.from(
    `<svg width="${S}" height="${S}" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="g"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><ellipse cx="${S / 2}" cy="${top + sh - 8}" rx="${sw * 0.42}" ry="${sw * 0.09}" fill="url(#g)"/></svg>`,
  );
  return sharp(backdrop)
    .composite([{ input: shadow }, { input: subject, left, top: Math.max(0, top) }])
    .png({ compressionLevel: 8 })
    .toBuffer();
}
