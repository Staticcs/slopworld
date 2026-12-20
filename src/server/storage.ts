// Owned storage for generated art and coin metadata (Supabase Storage, public bucket "slop").
// Objects are written once (no overwrite) so public URLs never change under a launched coin.
import "server-only";
import { config } from "./config";
import { serviceDb } from "./supabase";

export const BUCKET = "slop";

export function publicUrl(objectPath: string) {
  return `${config.supabase.url}/storage/v1/object/public/${BUCKET}/${objectPath}`;
}

export async function putObject(objectPath: string, body: Buffer | string, contentType: string) {
  const db = serviceDb();
  if (!db) throw new Error("storage_not_configured");
  const { error } = await db.storage.from(BUCKET).upload(objectPath, body, { contentType, upsert: false, cacheControl: "31536000" });
  if (error && !/exists/i.test(error.message)) throw new Error(`storage_upload_failed: ${error.message}`);
  return publicUrl(objectPath);
}
