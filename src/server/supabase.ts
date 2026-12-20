import "server-only";
import { createClient } from "@supabase/supabase-js";
import { config } from "./config";

/** Public (RLS-enforced) client. Safe for server routes that only read public data. */
export function publicDb() {
  if (!config.supabase.url || !config.supabase.anonKey) return null;
  return createClient(config.supabase.url, config.supabase.anonKey, { auth: { persistSession: false } });
}

/** Trusted worker client (bypasses RLS). Only for canonical writes; returns null until the key is set. */
export function serviceDb() {
  if (!config.supabase.url || !config.supabase.serviceKey) return null;
  return createClient(config.supabase.url, config.supabase.serviceKey, { auth: { persistSession: false } });
}
