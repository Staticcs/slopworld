// Durable daily spend caps (Supabase spend_ledger). Every paid call reserves before it runs.
import "server-only";
import { createHash } from "node:crypto";
import { serviceDb } from "./supabase";

export const ipHash = (ip: string) => createHash("sha256").update(`slop:${ip}`).digest("hex").slice(0, 20);

export class CapReached extends Error {}

export async function spendToday(kind: "text" | "image" | "3d" | null, ip?: string) {
  const db = serviceDb();
  if (!db) return null;
  const { data, error } = await db.rpc("spend_today", { k: kind, ip: ip ?? null });
  if (error) throw new Error(`spend ledger unavailable: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  return { usd: Number(row?.usd ?? 0), n: Number(row?.n ?? 0) };
}

/** Reserve an estimated cost; returns a settle function that records the actual cost. */
export async function reserve(kind: "text" | "image" | "3d", estimateUsd: number, capUsd: number, ip?: string, perIpLimit?: number) {
  const db = serviceDb();
  if (!db) throw new CapReached("ledger_not_configured"); // never spend without a durable ledger
  const all = await spendToday(kind);
  if (all && all.usd + estimateUsd > capUsd) throw new CapReached("budget_exhausted");
  if (ip && perIpLimit != null) {
    const mine = await spendToday(kind, ip);
    if (mine && mine.n >= perIpLimit) throw new CapReached("daily_limit_reached");
  }
  const { data, error } = await db.from("spend_ledger").insert({ kind, usd: estimateUsd, ip_hash: ip ?? null }).select("id").single();
  if (error) throw new CapReached("ledger_write_failed");
  return async (actualUsd: number | null) => {
    if (actualUsd == null) return;
    await db.from("spend_ledger").update({ usd: actualUsd }).eq("id", data.id);
  };
}
