// POST /api/studio/portrait {draftId, edits?} → generates the photoreal cutout + coin image (paid, capped).
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { generateImage, AiUnavailable } from "@/server/openrouter";
import { reserve, CapReached } from "@/server/spend";
import { processCutout, composeTokenImage } from "@/server/art";
import { putObject } from "@/server/storage";
import { serviceDb } from "@/server/supabase";
import { config } from "@/server/config";
import { portraitPrompt, validateCharacter, sanitizeTicker } from "@/prompts/v1/character";
import { bad, clientKey, UUID } from "@/server/http";

export const maxDuration = 180;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (typeof body?.draftId !== "string" || !UUID.test(body.draftId)) return bad("bad_draft");
  const db = serviceDb();
  if (!db) return bad("storage_not_configured", 503);
  const { data: draft } = await db.from("slop_drafts").select("*").eq("id", body.draftId).single();
  if (!draft || draft.status !== "editing") return bad("draft_not_editable", 409);
  if (draft.image_count >= config.openrouter.imagesPerDraft) return bad("draft_image_limit", 429, { limit: config.openrouter.imagesPerDraft });

  // creator edits to name/ticker/bio are saved alongside; the visual brief stays model-written
  const character = validateCharacter({ ...draft.character, ...pickEdits(body?.edits) }) ?? draft.character;
  const ip = await clientKey();
  let settle: (usd: number | null) => Promise<void>;
  try {
    settle = await reserve("image", config.openrouter.imageEstimateUsd, config.openrouter.imageDailyCapUsd, ip, config.openrouter.imagesPerIpPerDay);
  } catch (e) {
    return bad(e instanceof CapReached ? e.message : "ledger_error", 429);
  }
  try {
    const gen = await generateImage(portraitPrompt(draft.visual ?? character));
    await settle(gen.costUsd);
    const { cutout, meta, keyed } = await processCutout(gen.bytes);
    const token = await composeTokenImage(cutout);
    const v = randomUUID().slice(0, 8);
    const base = `drafts/${draft.id}/${v}`;
    const [cutoutUrl, tokenUrl] = await Promise.all([
      putObject(`${base}/world.png`, cutout, "image/png"),
      putObject(`${base}/coin.png`, token, "image/png"),
    ]);
    await db.from("slop_drafts").update({
      character, image_path: `${base}/world.png`, token_image_path: `${base}/coin.png`, sprite_meta: meta,
      image_count: draft.image_count + 1, updated_at: new Date().toISOString(),
    }).eq("id", draft.id);
    return NextResponse.json({ cutoutUrl, tokenUrl, spriteMeta: meta, keyedBackground: keyed, imagesLeft: config.openrouter.imagesPerDraft - draft.image_count - 1, model: gen.model, character });
  } catch (e) {
    await settle(0).catch(() => {});
    const msg = e instanceof AiUnavailable ? e.message : e instanceof Error ? e.message : "error";
    return bad(msg.startsWith("image_upstream_4") ? "image_declined" : "image_failed", 502, { detail: msg.slice(0, 200) });
  }
}

function pickEdits(e: unknown) {
  const r = (e ?? {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (typeof r.name === "string") out.name = r.name;
  if (typeof r.ticker === "string") out.ticker = sanitizeTicker(r.ticker);
  if (typeof r.bio === "string") out.bio = r.bio;
  return out;
}
