// POST /api/launch/prepare {draftId, creator, mint, edits} → writes coin metadata, builds + simulates the
// unsigned pump.fun create_v2 transaction (paired to the main coin). The creator's wallet signs it in the browser.
import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { serviceDb } from "@/server/supabase";
import { putObject, publicUrl } from "@/server/storage";
import { buildCreateTx, launchesEnabled, mainMint } from "@/server/solana";
import { validateCharacter, sanitizeTicker } from "@/prompts/v1/character";
import { slugFor, SITE } from "@/server/launch";
import { config } from "@/server/config";
import { bad, UUID, BASE58 } from "@/server/http";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!launchesEnabled()) return bad("launches_disabled", 503);
  const body = await req.json().catch(() => ({}));
  const { draftId, creator, mint } = body ?? {};
  if (typeof draftId !== "string" || !UUID.test(draftId)) return bad("bad_draft");
  if (typeof creator !== "string" || !BASE58.test(creator) || typeof mint !== "string" || !BASE58.test(mint)) return bad("bad_keys");
  const db = serviceDb();
  if (!db) return bad("storage_not_configured", 503);
  const { data: draft } = await db.from("slop_drafts").select("*").eq("id", draftId).single();
  if (!draft) return bad("draft_not_found", 404);
  if (draft.status === "launched") return bad("already_launched", 409, { mint: draft.mint });
  if (!draft.token_image_path || !draft.image_path) return bad("needs_portrait", 409);

  const e = (body.edits ?? {}) as Record<string, unknown>;
  const character = validateCharacter({
    ...draft.character,
    ...(typeof e.name === "string" ? { name: e.name } : {}),
    ...(typeof e.ticker === "string" ? { ticker: sanitizeTicker(e.ticker) } : {}),
    ...(typeof e.bio === "string" ? { bio: e.bio } : {}),
  });
  if (!character) return bad("invalid_character");
  const name = character.name.slice(0, 32);
  const symbol = character.ticker;
  if (symbol.length < 2) return bad("bad_ticker");

  const slug = slugFor(name, mint);
  const metadata = {
    name,
    symbol,
    description: `${character.bio} A resident of Slopworld (${character.fusion}).`.slice(0, 500),
    image: publicUrl(draft.token_image_path),
    showName: true,
    createdOn: SITE,
    website: `${SITE}/?r=${slug}`,
  };
  let uri: string;
  try {
    uri = await putObject(`meta/${mint}.json`, JSON.stringify(metadata), "application/json");
  } catch (err) {
    return bad("metadata_upload_failed", 502, { detail: String(err).slice(0, 160) });
  }

  let built;
  try {
    built = await buildCreateTx({ mint: new PublicKey(mint), creator: new PublicKey(creator), name, symbol, uri });
  } catch (err) {
    return bad("build_failed", 502, { detail: err instanceof Error ? `${err.name}: ${err.message}`.slice(0, 240) : String(err) });
  }
  if (built.simulation.err) {
    return bad("simulation_failed", 422, { simulation: built.simulation });
  }
  const { error } = await db.from("slop_drafts").update({ character, mint, creator_wallet: creator, updated_at: new Date().toISOString() }).eq("id", draftId).neq("status", "launched");
  if (error) return bad("draft_save_failed", 500, { detail: error.message });

  return NextResponse.json({
    tx: built.tx,
    lastValidBlockHeight: built.lastValidBlockHeight,
    review: {
      network: config.solana.network,
      program: "pump.fun create_v2",
      name, symbol, mint, creator,
      pairedTo: mainMint().toBase58(),
      quoteSource: built.quoteSource,
      metadataUri: uri,
      image: metadata.image,
      priorityFeeSol: built.priorityFeeSol,
      computeUnits: built.simulation.unitsConsumed,
      devBuy: "none",
      irreversible: "Creating a token on Solana is permanent. Name, ticker and image cannot be changed or removed from the blockchain afterwards; Slopworld can only hide it in this app.",
    },
  });
}
