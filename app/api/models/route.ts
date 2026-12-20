// GET /api/models — which residents have a ready 3D model (and which are still being built).
import { NextResponse } from "next/server";
import { publicDb } from "@/server/supabase";
import { model3dEnabled } from "@/server/model3d";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = publicDb();
  if (!db) return NextResponse.json({ enabled: false, models: [] });
  const { data, error } = await db.from("residents").select("slug, model_url, model_status, model_meta").not("admitted_at", "is", null);
  if (error) return NextResponse.json({ enabled: model3dEnabled(), models: [], error: error.message }, { status: 500 });
  return NextResponse.json(
    { enabled: model3dEnabled(), models: (data ?? []).map((r) => ({ slug: r.slug, url: r.model_status === "ready" ? r.model_url : null, status: r.model_status, yaw: (r.model_meta as { yaw?: number } | null)?.yaw ?? 0 })) },
    { headers: { "Cache-Control": "s-maxage=10, stale-while-revalidate=30" } },
  );
}
