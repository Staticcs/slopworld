// GET /api/health — which services are configured and reachable. Never returns secret values.
import { NextResponse } from "next/server";
import { config, aiEnabled } from "@/server/config";
import { publicDb } from "@/server/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  let supabase: { configured: boolean; reachable?: boolean; residents?: number; districts?: number; error?: string } = {
    configured: !!(config.supabase.url && config.supabase.anonKey),
  };
  const db = publicDb();
  if (db) {
    const [r, l] = await Promise.all([
      db.from("residents").select("id", { count: "exact", head: true }),
      db.from("locations").select("id", { count: "exact", head: true }),
    ]);
    supabase = { ...supabase, reachable: !r.error && !l.error, residents: r.count ?? 0, districts: l.count ?? 0, error: r.error?.message ?? l.error?.message };
  }
  return NextResponse.json({
    mode: config.mode,
    supabase,
    openrouter: {
      keyPresent: !!config.openrouter.key,
      externalJobsEnabled: config.externalJobs,
      active: aiEnabled(),
      textModel: config.openrouter.textModel,
      imageModel: config.openrouter.imageModel || null,
      dailyCapUsd: config.openrouter.dailyCapUsd,
    },
    supabaseServiceKeyPresent: !!config.supabase.serviceKey,
    solana: { network: config.solana.network || null, mainMintSet: !!config.solana.mainMint, productionTransactions: config.solana.productionTx },
  }, { headers: { "Cache-Control": "no-store" } });
}
