// pump.fun launch rails (server-only). The server never holds a user key and never signs for a user:
// it builds an unsigned create_v2 transaction, simulates it, relays the user-signed bytes, and verifies on-chain.
import "server-only";
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { OnlinePumpSdk, PUMP_SDK, PUMP_PROGRAM_ID, bondingCurvePda } from "@pump-fun/pump-sdk";
import { config } from "./config";

export const COMPUTE_BUDGET_ID = ComputeBudgetProgram.programId;
// Some wallets append Lighthouse assertion instructions (read-only guards). Allowed alongside the create.
const LIGHTHOUSE_ID = "L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95";
const CU_LIMIT = 450_000; // token-quoted creates are heavy (SDK guidance: ~200k+ for a pump-coin quote)
const CU_PRICE_MICROLAMPORTS = 60_000; // priority fee ≈ 0.000027 SOL at the limit

export function connection() {
  return new Connection(config.solana.rpcUrl, "confirmed");
}

export function mainMint(): PublicKey {
  if (!config.solana.mainMint) throw new Error("main_mint_not_configured");
  return new PublicKey(config.solana.mainMint);
}

export function launchesEnabled() {
  return config.solana.productionTx && !!config.solana.mainMint;
}

/** What the main coin looks like as a quote right now (eligibility, depth, decimals). */
export async function pairInfo() {
  const conn = connection();
  const quote = mainMint();
  const sdk = new OnlinePumpSdk(conn);
  try {
    const r = await sdk.resolveQuoteMint(quote);
    return {
      ok: true as const,
      mint: quote.toBase58(),
      source: r.source,
      decimals: r.decimals,
      quoteTokenProgram: r.quoteTokenProgram.toBase58(),
      newCoinDepth: r.pumpQuote?.depth ?? null,
      quoteCurveComplete: r.pumpQuote?.curve.bondingCurve.complete ?? null,
      quoteOwnQuote: r.pumpQuote?.curve.bondingCurve.quoteMint.toBase58() ?? null,
    };
  } catch (e) {
    return { ok: false as const, mint: quote.toBase58(), error: e instanceof Error ? `${e.name}: ${e.message}` : String(e) };
  }
}

export async function buildCreateTx(p: { mint: PublicKey; creator: PublicKey; name: string; symbol: string; uri: string }) {
  const conn = connection();
  const quote = mainMint();
  const sdk = new OnlinePumpSdk(conn);
  const r = await sdk.resolveQuoteMint(quote);
  const ix = await PUMP_SDK.createV2Instruction({
    mint: p.mint,
    name: p.name,
    symbol: p.symbol,
    uri: p.uri,
    creator: p.creator,
    user: p.creator,
    mayhemMode: false,
    quoteMint: quote,
    quoteTokenProgram: r.quoteTokenProgram,
    pumpQuote: r.source === "pumpCoin" ? r.pumpQuote?.accounts : undefined,
  });
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  const message = new TransactionMessage({
    payerKey: p.creator,
    recentBlockhash: blockhash,
    instructions: [
      ComputeBudgetProgram.setComputeUnitLimit({ units: CU_LIMIT }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: CU_PRICE_MICROLAMPORTS }),
      ix,
    ],
  }).compileToV0Message();
  const tx = new VersionedTransaction(message);
  const sim = await conn.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" });
  return {
    tx: Buffer.from(tx.serialize()).toString("base64"),
    blockhash,
    lastValidBlockHeight,
    quoteSource: r.source,
    simulation: { err: sim.value.err, unitsConsumed: sim.value.unitsConsumed ?? null, logs: (sim.value.logs ?? []).slice(-12) },
    priorityFeeSol: (CU_LIMIT * CU_PRICE_MICROLAMPORTS) / 1e6 / 1e9,
  };
}

/**
 * Only relay a transaction that is exactly a pump.fun create for this draft: the expected fee payer
 * and mint signed it, and it touches nothing but the compute budget and pump programs.
 */
export function checkSignedCreate(b64: string, expect: { creator: string; mint: string }) {
  const tx = VersionedTransaction.deserialize(Buffer.from(b64, "base64"));
  if (tx.message.addressTableLookups.length) throw new Error("lookup_tables_not_expected");
  const keys = tx.message.staticAccountKeys.map((k) => k.toBase58());
  if (keys[0] !== expect.creator) throw new Error("fee_payer_mismatch");
  if (!keys.includes(expect.mint)) throw new Error("mint_missing");
  const signerCount = tx.message.header.numRequiredSignatures;
  const signers = keys.slice(0, signerCount);
  if (!signers.includes(expect.mint) || !signers.includes(expect.creator)) throw new Error("signers_mismatch");
  if (tx.signatures.some((s) => s.every((b) => b === 0))) throw new Error("not_fully_signed");
  const allowed = new Set([COMPUTE_BUDGET_ID.toBase58(), PUMP_PROGRAM_ID.toBase58(), LIGHTHOUSE_ID]);
  for (const ix of tx.message.compiledInstructions) {
    const pid = keys[ix.programIdIndex];
    if (!allowed.has(pid)) throw new Error(`unexpected_program:${pid}`);
  }
  return tx;
}

export async function relay(tx: VersionedTransaction) {
  const conn = connection();
  return conn.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 4, preflightCommitment: "confirmed" });
}

/** Verify on-chain from trusted RPC data: tx succeeded, curve exists under pump, quote is the main coin, creator matches. */
export async function verifyLaunch(p: { signature: string; mint: string; creator: string }) {
  const conn = connection();
  const status = await conn.getSignatureStatus(p.signature, { searchTransactionHistory: true });
  const st = status.value;
  if (!st) return { state: "pending" as const };
  if (st.err) return { state: "failed" as const, error: JSON.stringify(st.err) };
  if (st.confirmationStatus !== "confirmed" && st.confirmationStatus !== "finalized") return { state: "pending" as const };
  const curveInfo = await conn.getAccountInfo(bondingCurvePda(new PublicKey(p.mint)));
  if (!curveInfo || !curveInfo.owner.equals(PUMP_PROGRAM_ID)) return { state: "failed" as const, error: "bonding_curve_missing" };
  const curve = PUMP_SDK.decodeBondingCurve(curveInfo);
  if (!curve.quoteMint.equals(mainMint())) return { state: "failed" as const, error: "wrong_quote_mint" };
  if (curve.creator.toBase58() !== p.creator) return { state: "failed" as const, error: "creator_mismatch" };
  return { state: "confirmed" as const, depth: (curve as unknown as { depth?: number }).depth ?? null };
}
