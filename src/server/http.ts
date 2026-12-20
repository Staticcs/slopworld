import "server-only";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { ipHash } from "./spend";

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}
export async function clientKey() {
  return ipHash(await clientIp());
}
export const bad = (error: string, status = 400, extra: Record<string, unknown> = {}) => NextResponse.json({ error, ...extra }, { status });
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
