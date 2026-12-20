// Image → 3D models via fal.ai (server-only). Jobs go through fal's queue; the server polls on demand
// (/api/models/tick) so no long-running worker is needed. Results are optimised for the web and stored
// in our own bucket, so we never depend on fal's temporary download links.
import "server-only";
import { NodeIO, type Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, weld, simplify, textureCompress, meshopt, getBounds } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const env = (k: string) => (process.env[k] ?? "").trim();
export const MODEL3D = {
  key: () => env("FAL_KEY"),
  model: () => env("FAL_3D_MODEL") || "fal-ai/hunyuan3d-v3/image-to-3d",
  faceCount: () => Number(env("FAL_3D_FACE_COUNT") || 40000),
  // Hunyuan3D v3 Normal $0.375 + custom face count $0.15 (fal pricing page, 2026-12)
  estimateUsd: () => Number(env("FAL_3D_ESTIMATE_USD") || 0.525),
  dailyCapUsd: () => Number(env("SLOP_3D_DAILY_CAP_USD") || 10),
  maxInFlight: 3,
  targetTriangles: 24000,
  textureSize: 1024,
};
// Off unless explicitly switched on: 3D jobs cost fal.ai credit and Vercel function time.
export const model3dEnabled = () => !!MODEL3D.key() && env("SLOP_3D_ENABLED") === "true";

type FalSubmit = { request_id: string; status_url: string; response_url: string };

export async function submitImageTo3D(imageUrl: string): Promise<FalSubmit> {
  const model = MODEL3D.model();
  const body: Record<string, unknown> = /hunyuan/.test(model)
    ? { input_image_url: imageUrl, generate_type: "Normal", face_count: MODEL3D.faceCount(), enable_pbr: false }
    : { image_url: imageUrl, input_image_url: imageUrl };
  const res = await fetch(`https://queue.fal.run/${model}`, {
    method: "POST",
    headers: { Authorization: `Key ${MODEL3D.key()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`fal_submit_${res.status}:${(await res.text()).slice(0, 200)}`);
  const j = (await res.json()) as FalSubmit;
  if (!j.request_id || !j.status_url || !j.response_url) throw new Error("fal_submit_malformed");
  return j;
}

export async function pollJob(job: { status_url: string; response_url: string }) {
  const s = await fetch(job.status_url, { headers: { Authorization: `Key ${MODEL3D.key()}` } });
  if (!s.ok && s.status !== 202) throw new Error(`fal_status_${s.status}`);
  const st = (await s.json()) as { status: string };
  if (st.status !== "COMPLETED") return { state: "running" as const, status: st.status };
  const r = await fetch(job.response_url, { headers: { Authorization: `Key ${MODEL3D.key()}` } });
  const out = (await r.json()) as Record<string, unknown>;
  if (!r.ok || out.error || out.detail) return { state: "failed" as const, error: JSON.stringify(out.error ?? out.detail ?? r.status).slice(0, 300) };
  const pick = (o: unknown) => (o && typeof o === "object" && "url" in o ? String((o as { url: string }).url) : null);
  const url =
    pick(out.model_glb) ??
    pick(out.model_mesh) ??
    pick((out.model_urls as Record<string, unknown> | undefined)?.glb) ??
    null;
  if (!url) return { state: "failed" as const, error: "no_glb_in_result" };
  return { state: "done" as const, glbUrl: url };
}

let ready: Promise<unknown> | null = null;
async function io() {
  ready ??= Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  await ready;
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
}

function triangleCount(doc: Document) {
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      n += idx ? idx.getCount() / 3 : (prim.getAttribute("POSITION")?.getCount() ?? 0) / 3;
    }
  return Math.round(n);
}

/** Simplify to ~24k triangles, shrink textures to 1024 WebP, meshopt-compress. Returns GLB bytes + stats. */
export async function optimizeGlb(input: Uint8Array) {
  const nio = await io();
  const doc = await nio.readBinary(input);
  const before = triangleCount(doc);
  const ratio = Math.min(1, MODEL3D.targetTriangles / Math.max(1, before));
  await doc.transform(
    dedup(),
    prune(),
    weld(),
    ...(ratio < 0.95 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002 })] : []),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [MODEL3D.textureSize, MODEL3D.textureSize], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const b = scene ? getBounds(scene) : { min: [0, 0, 0], max: [1, 1, 1] };
  const out = await nio.writeBinary(doc);
  return {
    bytes: Buffer.from(out),
    stats: { trianglesBefore: before, trianglesAfter: triangleCount(doc), bytes: out.byteLength, bounds: { min: b.min, max: b.max } },
  };
}
