// GET /api/pair — the main coin every slop is paired to, as pump.fun sees it right now.
import { NextResponse } from "next/server";
import { pairInfo, launchesEnabled } from "@/server/solana";
import { config } from "@/server/config";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!config.solana.mainMint) return NextResponse.json({ configured: false, launchesEnabled: false });
  const info = await pairInfo();
  // A configured main coin that pump.fun doesn't know yet (not launched) is a normal pre-launch state.
  const waitingForMainCoin = !info.ok && /UnsupportedQuoteMint/.test(info.error ?? "");
  return NextResponse.json(
    { configured: true, launchesEnabled: launchesEnabled() && info.ok, waitingForMainCoin, network: config.solana.network, ...info },
    { headers: { "Cache-Control": "s-maxage=30" } },
  );
}
