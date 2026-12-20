// GET /api/pair/debug — on-chain facts about the configured main coin (read-only, no secrets).
import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { bondingCurvePda, PUMP_PROGRAM_ID, PUMP_SDK } from "@pump-fun/pump-sdk";
import { connection, mainMint } from "@/server/solana";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const conn = connection();
    const mint = mainMint();
    const curve = bondingCurvePda(mint);
    const [mintInfo, curveInfo] = await conn.getMultipleAccountsInfo([mint, curve]);
    let curveState: Record<string, unknown> | null = null;
    if (curveInfo && curveInfo.owner.equals(PUMP_PROGRAM_ID)) {
      const c = PUMP_SDK.decodeBondingCurve(curveInfo);
      curveState = { complete: c.complete, quoteMint: c.quoteMint.toBase58(), creator: c.creator.toBase58(), depth: (c as unknown as { depth?: number }).depth ?? null };
    }
    const sigs = mintInfo ? await conn.getSignaturesForAddress(mint, { limit: 1 }).catch(() => []) : [];
    return NextResponse.json({
      mint: mint.toBase58(),
      mintAccountExists: !!mintInfo,
      mintOwnerProgram: mintInfo?.owner.toBase58() ?? null,
      pumpBondingCurve: curve.toBase58(),
      bondingCurveExists: !!curveInfo,
      bondingCurveOwner: curveInfo?.owner.toBase58() ?? null,
      curveState,
      latestSignature: sigs[0]?.signature ?? null,
      expectedPumpProgram: new PublicKey(PUMP_PROGRAM_ID).toBase58(),
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
