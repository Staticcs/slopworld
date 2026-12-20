// GET /api/residents — launched (non-demo) residents for the world.
import { NextResponse } from "next/server";
import { publicDb } from "@/server/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = publicDb();
  if (!db) return NextResponse.json({ residents: [] });
  const { data, error } = await db
    .from("residents")
    .select("slug, name, fusion, occupation, voice, bio, ticker, token_mint, quote_mint, creator_wallet, sprite_url, sprite_meta, portrait_url, height_world, motion, current_thought, home_location, admitted_at")
    .eq("is_demo", false)
    .not("token_mint", "is", null)
    .order("admitted_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ residents: [], error: error.message }, { status: 500 });
  return NextResponse.json({ residents: data ?? [] }, { headers: { "Cache-Control": "s-maxage=15, stale-while-revalidate=60" } });
}
