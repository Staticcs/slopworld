// POST /api/studio/character {idea, draftId?} → AI-written character + art brief, saved as a draft.
import { NextResponse } from "next/server";
import { structured, rateLimit, AiUnavailable } from "@/server/openrouter";
import { CHARACTER_V1, validateCharacter } from "@/prompts/v1/character";
import { serviceDb } from "@/server/supabase";
import { bad, clientIp, clientKey, UUID } from "@/server/http";

export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const idea = typeof body?.idea === "string" ? body.idea.replace(/\s+/g, " ").trim().slice(0, 400) : "";
  if (idea.length < 4) return bad("idea_too_short");
  if (!rateLimit(await clientIp())) return bad("slow_down", 429);
  const db = serviceDb();
  if (!db) return bad("storage_not_configured", 503);
  try {
    const raw = await structured({ system: CHARACTER_V1.system, input: { idea }, schemaName: "character", schema: CHARACTER_V1.schema, maxTokens: 1200, estimateUsd: 0.004 });
    if ((raw as { status?: string }).status === "needs_input") return bad("needs_more_detail", 422);
    const character = validateCharacter(raw);
    if (!character) return bad("invalid_output", 502);
    const ip = await clientKey();
    const existing = typeof body?.draftId === "string" && UUID.test(body.draftId) ? body.draftId : null;
    const row = { concept: idea, character, visual: { visualDescription: character.visualDescription, identityAnchors: character.identityAnchors, action: character.action }, ip_hash: ip, updated_at: new Date().toISOString() };
    const q = existing
      ? db.from("slop_drafts").update(row).eq("id", existing).eq("status", "editing").select("id, image_count").single()
      : db.from("slop_drafts").insert(row).select("id, image_count").single();
    const { data, error } = await q;
    if (error || !data) return bad("draft_save_failed", 500);
    return NextResponse.json({ draftId: data.id, imageCount: data.image_count, character, prompt: CHARACTER_V1.version });
  } catch (e) {
    return bad(e instanceof AiUnavailable ? e.message.split(" ")[0] : "error", 503);
  }
}
