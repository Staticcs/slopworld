// GET /api/pair — the main coin every slop is paired to, as pump.fun sees it right now.
import { NextResponse } from "next/server";
import { pairInfo, launchesEnabled } from "@/server/solana";
import { config } from "@/server/config";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!config.solana.mainMint) return NextResponse.json({ configured: false, launchesEnabled: false });
  const info = await pairInfo();
  return NextResponse.json({ configured: true, launchesEnabled: launchesEnabled() && info.ok, network: config.solana.network, ...info }, { headers: { "Cache-Control": "s-maxage=30" } });
}
