// Runtime prompt v1 — 1. Suggestions and mutations (brief §04).
import { SHARED_V1 } from "./shared";

export const SUGGEST_V1 = {
  version: "suggest-v1",
  system: `${SHARED_V1}

Given mode, currentConcept, lockedFields, meter, recentSuggestions and seed, write exactly three short, visually distinct ideas. Keep locked values verbatim. For Surprise Me, vary the body plan, material and setting across all three. For Mutate, change one unlocked physical feature per option. For Make It Worse, exaggerate one functional absurdity without adding a pile of accessories. At 0–25 keep one strange trait. At 26–60 integrate an animal and a useful object. At 61–85 give the fusion a ridiculous job. At 86–100 add a physical contradiction that is still readable in one picture. Never repeat recent suggestions. Each pitch is one sentence under 90 characters.`,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["options"],
    properties: {
      options: {
        type: "array",
        minItems: 3,
        maxItems: 3,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["creature", "object", "occupation", "personality", "ability", "weakness", "pitch"],
          properties: {
            creature: { type: "string" }, object: { type: "string" }, occupation: { type: "string" },
            personality: { type: "string" }, ability: { type: "string" }, weakness: { type: "string" }, pitch: { type: "string" },
          },
        },
      },
    },
  },
};

export type Suggestion = { creature: string; object: string; occupation: string; personality: string; ability: string; weakness: string; pitch: string };

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");
/** Validate model output before it reaches the client. */
export function validateSuggestions(raw: unknown): Suggestion[] | null {
  const opts = (raw as { options?: unknown[] })?.options;
  if (!Array.isArray(opts) || opts.length !== 3) return null;
  const out = opts.map((o) => {
    const r = o as Record<string, unknown>;
    return {
      creature: clip(r.creature, 40), object: clip(r.object, 40), occupation: clip(r.occupation, 60),
      personality: clip(r.personality, 60), ability: clip(r.ability, 80), weakness: clip(r.weakness, 80), pitch: clip(r.pitch, 120),
    };
  });
  return out.every((s) => s.creature && s.object && s.pitch) ? out : null;
}
