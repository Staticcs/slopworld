// POST /api/launch/send {draftId, signedTx} → checks it is exactly this draft's create, relays it, records the signature.
import { NextResponse } from "next/server";
import { serviceDb } from "@/server/supabase";
import { checkSignedCreate, relay, launchesEnabled, mainMint } from "@/server/solana";
import { config } from "@/server/config";
import { bad, UUID } from "@/server/http";

export async function POST(req: Request) {
  if (!launchesEnabled()) return bad("launches_disabled", 503);
  const body = await req.json().catch(() => ({}));
  if (typeof body?.draftId !== "string" || !UUID.test(body.draftId) || typeof body?.signedTx !== "string" || body.signedTx.length > 4000) return bad("bad_request");
  const db = serviceDb();
  if (!db) return bad("storage_not_configured", 503);
  const { data: draft } = await db.from("slop_drafts").select("id, mint, creator_wallet, status").eq("id", body.draftId).single();
  if (!draft?.mint || !draft.creator_wallet) return bad("not_prepared", 409);
  if (draft.status === "launched") return bad("already_launched", 409);
  let tx;
  try {
    tx = checkSignedCreate(body.signedTx, { creator: draft.creator_wallet, mint: draft.mint });
  } catch (e) {
    return bad("rejected_transaction", 400, { detail: e instanceof Error ? e.message : String(e) });
  }
  let signature: string;
  try {
    signature = await relay(tx);
  } catch (e) {
    return bad("send_failed", 502, { detail: e instanceof Error ? e.message.slice(0, 300) : String(e) });
  }
  await db.from("slop_drafts").update({ status: "launching", updated_at: new Date().toISOString() }).eq("id", draft.id);
  await db.from("launches").upsert({
    slop_draft_id: draft.id, creator_wallet: draft.creator_wallet, network: config.solana.network, mode: "production",
    status: "mint_confirmed", token_mint: draft.mint, quote_mint: mainMint().toBase58(), signature,
  }, { onConflict: "slop_draft_id" });
  return NextResponse.json({ signature });
}
