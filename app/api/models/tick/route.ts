// POST /api/models/tick — advance 3D model jobs (bounded work: ≤3 jobs in flight, daily spend cap).
import { NextResponse } from "next/server";
import { tickModels } from "@/server/models-tick";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

let last = 0;
async function run() {
  // light debounce per instance: the world page calls this while models are pending
  if (Date.now() - last < 8000) return NextResponse.json({ skipped: true });
  last = Date.now();
  try {
    return NextResponse.json(await tickModels());
  } catch (e) {
    return NextResponse.json({ error: String(e).slice(0, 200) }, { status: 500 });
  }
}
export const POST = run;
export const GET = run;
