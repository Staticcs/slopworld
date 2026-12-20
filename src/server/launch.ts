import "server-only";
import type { Character } from "@/prompts/v1/character";

export const MOTION: Record<Character["locomotion"], string> = { walk: "feet", wheels: "wheels", hover: "hover", hop: "hop", shuffle: "shuffle", tentacles: "tentacles" };
export const HEIGHT: Record<Character["size"], number> = { small: 96, medium: 132, large: 170 };
export const HOME_ID: Record<string, string> = {
  "Slop City": "slop-city", "The Factory": "the-factory", "The Trenches": "the-trenches", "Slop Prison": "slop-prison",
  "The Mansion": "the-mansion", "The Void": "the-void", "The Graveyard": "the-graveyard",
};
export function slugFor(name: string, mint: string) {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "slop";
  return `${base}-${mint.slice(0, 5).toLowerCase()}`;
}
export const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://slopverse.fun";
