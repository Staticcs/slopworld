// Advances 3D model jobs: polls in-flight fal requests, finalises results, queues new residents.
// Safe to call concurrently: every state change is a guarded update that only one caller can win.
import "server-only";
import { randomUUID } from "node:crypto";
import { serviceDb } from "./supabase";
import { putObject } from "./storage";
import { reserve, CapReached } from "./spend";
import { MODEL3D, model3dEnabled, submitImageTo3D, pollJob, optimizeGlb } from "./model3d";

type Job = { request_id: string; status_url: string; response_url: string; model: string; submitted_at: string; finalizing_at?: string };
type Row = { id: string; slug: string; model_status: string; model_job: Job | null; model_attempts: number; sprite_url: string | null };

const MINUTES = (iso?: string) => (iso ? (Date.now() - Date.parse(iso)) / 60000 : Infinity);

export async function tickModels() {
  if (!model3dEnabled()) return { enabled: false };
  const db = serviceDb();
  if (!db) return { enabled: false, error: "storage_not_configured" };
  const log: string[] = [];

  // 1) advance in-flight jobs
  const { data: inflight } = await db.from("residents").select("id, slug, model_status, model_job, model_attempts, sprite_url")
    .in("model_status", ["queued", "processing", "finalizing"]).limit(10);
  for (const r of (inflight ?? []) as Row[]) {
    const job = r.model_job;
    if (!job) { await db.from("residents").update({ model_status: "none" }).eq("id", r.id); continue; }
    if (r.model_status === "finalizing") {
      if (MINUTES(job.finalizing_at) > 8) await db.from("residents").update({ model_status: "processing" }).eq("id", r.id).eq("model_status", "finalizing");
      continue;
    }
    let res;
    try { res = await pollJob(job); } catch (e) { log.push(`${r.slug}: poll error ${String(e).slice(0, 80)}`); continue; }
    if (res.state === "running") {
      if (res.status === "IN_PROGRESS" && r.model_status === "queued") await db.from("residents").update({ model_status: "processing" }).eq("id", r.id);
      if (MINUTES(job.submitted_at) > 30) await fail(r, "timeout");
      continue;
    }
    if (res.state === "failed") { await fail(r, res.error); continue; }
    // claim finalisation
    const { data: claimed } = await db.from("residents")
      .update({ model_status: "finalizing", model_job: { ...job, finalizing_at: new Date().toISOString() } })
      .eq("id", r.id).in("model_status", ["queued", "processing"]).select("id").maybeSingle();
    if (!claimed) continue;
    try {
      const dl = await fetch(res.glbUrl);
      if (!dl.ok) throw new Error(`download_${dl.status}`);
      const raw = new Uint8Array(await dl.arrayBuffer());
      if (raw.byteLength > 120 * 1024 * 1024) throw new Error("glb_too_large");
      const { bytes, stats } = await optimizeGlb(raw);
      const url = await putObject(`models/${r.slug}/${randomUUID().slice(0, 8)}.glb`, bytes, "model/gltf-binary");
      await db.from("residents").update({ model_status: "ready", model_url: url, model_meta: { ...stats, source: job.model } }).eq("id", r.id);
      log.push(`${r.slug}: ready (${stats.trianglesAfter} tris, ${(stats.bytes / 1e6).toFixed(1)} MB)`);
    } catch (e) {
      await fail(r, String(e).slice(0, 200));
    }
  }

  // 2) queue new residents while there are free slots
  const { count } = await db.from("residents").select("id", { count: "exact", head: true }).in("model_status", ["queued", "processing", "finalizing"]);
  let slots = MODEL3D.maxInFlight - (count ?? 0);
  if (slots > 0) {
    const { data: todo } = await db.from("residents").select("id, slug, model_status, model_job, model_attempts, sprite_url")
      .eq("model_status", "none").not("sprite_url", "is", null).not("admitted_at", "is", null).neq("status", "hidden")
      .lt("model_attempts", 3).order("is_demo", { ascending: true }).order("admitted_at", { ascending: true }).limit(slots);
    for (const r of (todo ?? []) as Row[]) {
      if (slots <= 0) break;
      const { data: claimed } = await db.from("residents").update({ model_status: "queued" }).eq("id", r.id).eq("model_status", "none").select("id").maybeSingle();
      if (!claimed) continue;
      let settle: (usd: number | null) => Promise<void>;
      try {
        settle = await reserve("3d", MODEL3D.estimateUsd(), MODEL3D.dailyCapUsd());
      } catch (e) {
        await db.from("residents").update({ model_status: "none" }).eq("id", r.id);
        log.push(`cap: ${e instanceof CapReached ? e.message : "ledger_error"}`);
        break;
      }
      try {
        const sub = await submitImageTo3D(r.sprite_url!);
        const job: Job = { ...sub, model: MODEL3D.model(), submitted_at: new Date().toISOString() };
        await db.from("residents").update({ model_job: job, model_attempts: r.model_attempts + 1 }).eq("id", r.id);
        await settle(MODEL3D.estimateUsd());
        slots--;
        log.push(`${r.slug}: queued`);
      } catch (e) {
        await settle(0);
        const msg = String(e);
        if (/fal_submit_(401|402|403)/.test(msg)) {
          // account problem (bad key, no balance): not this resident's fault, so don't use up its retries
          await db.from("residents").update({ model_status: "none" }).eq("id", r.id);
          log.push(`fal account: ${msg.slice(0, 160)}`);
          break;
        }
        await fail(r, msg.slice(0, 200));
      }
    }
  }
  return { enabled: true, log };

  async function fail(r: Row, error: string) {
    const retry = r.model_attempts < 2;
    await db!.from("residents").update({
      model_status: retry ? "none" : "failed",
      model_job: { ...(r.model_job ?? {}), error },
      model_attempts: r.model_attempts + (r.model_job ? 0 : 1),
    }).eq("id", r.id);
    log.push(`${r.slug}: failed (${error.slice(0, 60)})${retry ? ", will retry" : ""}`);
  }
}
