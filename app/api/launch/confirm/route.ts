// POST /api/launch/confirm {draftId, signature} → verifies on-chain, then admits the resident to the world (once).
import { NextResponse, after } from "next/server";
import { tickModels } from "@/server/models-tick";
import { serviceDb } from "@/server/supabase";
import { verifyLaunch, mainMint } from "@/server/solana";
import { publicUrl } from "@/server/storage";
import { MOTION, HEIGHT, HOME_ID, slugFor } from "@/server/launch";
import type { Character } from "@/prompts/v1/character";
import { bad, UUID } from "@/server/http";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (typeof body?.draftId !== "string" || !UUID.test(body.draftId) || typeof body?.signature !== "string" || body.signature.length > 100) return bad("bad_request");
  const db = serviceDb();
  if (!db) return bad("storage_not_configured", 503);
  const { data: draft } = await db.from("slop_drafts").select("*").eq("id", body.draftId).single();
  if (!draft?.mint || !draft.creator_wallet) return bad("not_prepared", 409);
  const c = draft.character as Character;
  const slug = slugFor(c.name, draft.mint);
  const done = () => NextResponse.json({ state: "confirmed", slug, mint: draft.mint, pumpUrl: `https://pump.fun/coin/${draft.mint}` });
  if (draft.status === "launched") return done();

  const v = await verifyLaunch({ signature: body.signature, mint: draft.mint, creator: draft.creator_wallet });
  if (v.state !== "confirmed") {
    if (v.state === "failed") {
      await db.from("slop_drafts").update({ status: "editing" }).eq("id", draft.id);
      await db.from("launches").update({ status: "failed" }).eq("slop_draft_id", draft.id);
    }
    return NextResponse.json(v, { status: v.state === "failed" ? 409 : 202 });
  }
  const { data: resident, error } = await db.from("residents").upsert({
    slug, name: c.name, fusion: c.fusion, occupation: c.occupation, voice: c.voice, bio: c.bio, goal: c.goal, weakness: c.weakness,
    traits: c.traits, motion: MOTION[c.locomotion] ?? "feet", home_location: HOME_ID[c.home] ?? "slop-city", current_thought: c.thought,
    ticker: c.ticker, token_mint: draft.mint, quote_mint: mainMint().toBase58(), creator_wallet: draft.creator_wallet,
    sprite_url: publicUrl(draft.image_path), sprite_meta: draft.sprite_meta, portrait_url: publicUrl(draft.token_image_path),
    height_world: HEIGHT[c.size] ?? 132, is_demo: false, admitted_at: new Date().toISOString(),
  }, { onConflict: "token_mint" }).select("id").single();
  if (error || !resident) return bad("admission_failed", 500, { detail: error?.message });
  await db.from("launches").update({ status: "admitted", resident_id: resident.id }).eq("slop_draft_id", draft.id);
  await db.from("slop_drafts").update({ status: "launched", updated_at: new Date().toISOString() }).eq("id", draft.id);
  await db.from("world_events").insert({
    idempotency_key: `arrival:${draft.mint}`, kind: "arrival", location_id: "the-factory", participants: [resident.id],
    beat: `${c.name} arrives through The Factory.`, lines: [{ speakerId: slug, text: c.firstEncounter.slice(0, 85) }],
  });
  after(() => tickModels().catch(() => {})); // start building the 3D model right away
  return done();
}
