// POST /api/suggest — three creature ideas. Uses OpenRouter when enabled and within caps;
// otherwise returns hand-written fallbacks so the studio always works.
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { structured, rateLimit, AiUnavailable } from "@/server/openrouter";
import { SUGGEST_V1, validateSuggestions, type Suggestion } from "@/prompts/v1/suggestions";

const FALLBACK: Suggestion[] = [
  { creature: "heron", object: "parking meter", occupation: "lifeguard", personality: "painfully literal", ability: "charges by the minute", weakness: "loose change", pitch: "A heron charges the tide for overstaying." },
  { creature: "tortoise", object: "vending machine", occupation: "snack dealer", personality: "unhurried", ability: "dispenses one crisp an hour", weakness: "jammed coins", pitch: "A tortoise dispenses one crisp packet per hour." },
  { creature: "goat", object: "office chair", occupation: "middle manager", personality: "stubborn", ability: "swivels to avoid questions", weakness: "stairs", pitch: "A goat on castors who refuses to leave the meeting." },
  { creature: "pelican", object: "filing cabinet", occupation: "archivist", personality: "nosy", ability: "files paperwork by smell", weakness: "staples", pitch: "A pelican that swallows paperwork and files it by smell." },
  { creature: "hedgehog", object: "hairbrush", occupation: "stylist", personality: "opinionated", ability: "detangles anything", weakness: "balloons", pitch: "A hedgehog with strong opinions about your fringe." },
  { creature: "walrus", object: "espresso grinder", occupation: "barista", personality: "loud", ability: "grinds beans with his tusks", weakness: "decaf", pitch: "A walrus who grinds beans with his tusks, loudly." },
];

const MODES = new Set(["surprise", "mutate", "worse"]);

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const mode = MODES.has(body?.mode) ? body.mode : "surprise";
  const meter = Math.max(0, Math.min(100, Number(body?.meter) || 50));
  const currentConcept = typeof body?.currentConcept === "string" ? body.currentConcept.slice(0, 280) : "";
  const recent = Array.isArray(body?.recentSuggestions) ? body.recentSuggestions.slice(0, 12).map((s: unknown) => String(s).slice(0, 120)) : [];
  const fallback = () => {
    const start = Math.floor(Math.random() * FALLBACK.length);
    return [0, 1, 2].map((i) => FALLBACK[(start + i) % FALLBACK.length]);
  };

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimit(ip)) return NextResponse.json({ source: "fallback", reason: "rate_limited", options: fallback() });

  try {
    const raw = await structured({
      system: SUGGEST_V1.system,
      input: { mode, currentConcept, lockedFields: [], meter, recentSuggestions: recent, seed: Math.floor(Math.random() * 1e6) },
      schemaName: "suggestions",
      schema: SUGGEST_V1.schema,
      maxTokens: 700,
    });
    const options = validateSuggestions(raw);
    if (!options) return NextResponse.json({ source: "fallback", reason: "invalid_output", options: fallback() });
    return NextResponse.json({ source: "ai", prompt: SUGGEST_V1.version, options });
  } catch (e) {
    const reason = e instanceof AiUnavailable ? e.message.split(" ")[0] : "error";
    return NextResponse.json({ source: "fallback", reason, options: fallback() });
  }
}
