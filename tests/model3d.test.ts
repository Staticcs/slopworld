import { describe, expect, it } from "vitest";
import { Document, NodeIO } from "@gltf-transform/core";
import sharp from "sharp";

// A heavy synthetic "creature": a 120k-triangle sphere with a 2048px PNG texture, like an image-to-3D result.
async function heavyGlb() {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const seg = 245, ring = 245;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= ring; i++) for (let j = 0; j <= seg; j++) {
    const v = i / ring, u = j / seg, th = v * Math.PI, ph = u * Math.PI * 2;
    pos.push(Math.sin(th) * Math.cos(ph), Math.cos(th) + 1, Math.sin(th) * Math.sin(ph));
    uv.push(u, v);
  }
  for (let i = 0; i < ring; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const png = await sharp({ create: { width: 2048, height: 2048, channels: 3, background: "#c86428" } }).png().toBuffer();
  const tex = doc.createTexture("base").setImage(new Uint8Array(png)).setMimeType("image/png");
  const mat = doc.createMaterial("skin").setBaseColorTexture(tex);
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(pos)).setBuffer(buffer))
    .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(uv)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(idx)).setBuffer(buffer))
    .setMaterial(mat);
  const mesh = doc.createMesh("creature").addPrimitive(prim);
  doc.createScene().addChild(doc.createNode("creature").setMesh(mesh));
  return new NodeIO().writeBinary(doc);
}

describe("3D model optimisation", () => {
  it("cuts triangles and texture size and keeps the model valid", async () => {
    const { optimizeGlb } = await import("@/server/model3d");
    const input = await heavyGlb();
    const { bytes, stats } = await optimizeGlb(input);
    expect(stats.trianglesBefore).toBeGreaterThan(100000);
    expect(stats.trianglesAfter).toBeLessThan(30000);
    expect(bytes.byteLength).toBeLessThan(input.byteLength / 4);
    expect(stats.bounds.max[1]).toBeGreaterThan(1.9);
    expect(bytes.subarray(0, 4).toString()).toBe("glTF");
  }, 60000);
});
