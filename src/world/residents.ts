// SEEDED DEMO RESIDENTS — fiction for the visual proof. Never written to live feeds or market tables.
// Sprites are temporary cutouts derived from the owner's Slopworld banner (see art/manifest.json).
import sprites from "./sprites.json";

export type Motion = "wheels" | "feet" | "hover" | "hop" | "shuffle" | "tentacles";

export type Relationship = { with: string; kind: "rival" | "friend" | "client" | "wary"; note: string; incident?: string };

export type ResidentDef = {
  id: string;
  name: string;
  fusion: string; // "animal × object"
  occupation: string;
  voice: string;
  thought: string;
  sprite: string; // key in sprites.json
  heightWorld: number; // on-map height in world units at zoom 1
  motion: Motion;
  speed: number; // world units / second
  home: string;
  relationships: Relationship[];
  idleLines: string[];
  demo: true;
};

type SpriteMeta = { w: number; h: number; anchor: [number, number]; motion: string };
export const SPRITES = sprites as unknown as Record<string, SpriteMeta>;

export const RESIDENTS: ResidentDef[] = [
  {
    id: "shrimplift", name: "Shrimplift Romano", fusion: "shrimp × forklift", occupation: "Wholesale sugar logistics",
    voice: "Calm, procedural, a little wounded.", thought: "One cube. Both tines. No sudden moves.",
    sprite: "shrimplift", heightWorld: 178, motion: "wheels", speed: 62, home: "Slop City",
    relationships: [
      { with: "goosegt", kind: "rival", note: "Has not forgiven the honk.", incident: "sugar-cube" },
      { with: "toastcat", kind: "client", note: "Delivers one cube every morning." },
    ],
    idleLines: ["Pallet's empty. Heart's full.", "Beep. Beep. Reversing emotionally.", "Do not stand under the tines."],
    demo: true,
  },
  {
    id: "toastcat", name: "Toasted Earl", fusion: "cat × toaster", occupation: "Runs the plaza breakfast stand",
    voice: "Imperious. Speaks in brunch.", thought: "That cube was ordered in March.",
    sprite: "toastcat", heightWorld: 124, motion: "feet", speed: 70, home: "Slop City",
    relationships: [
      { with: "shrimplift", kind: "client", note: "Only supplier he trusts." },
      { with: "goosegt", kind: "wary", note: "Banned from the stand after the bagel." },
    ],
    idleLines: ["Lightly golden is a lifestyle.", "Who touched the dial?", "Crumbs are a compliment."],
    demo: true,
  },
  {
    id: "goosegt", name: "Goose GT", fusion: "goose × sports car", occupation: "Unlicensed courier",
    voice: "Loud. Every sentence is a honk.", thought: "If it shines, it's mine on the first honk.",
    sprite: "goosegt", heightWorld: 128, motion: "wheels", speed: 150, home: "The Trenches",
    relationships: [
      { with: "shrimplift", kind: "rival", note: "Calls it 'the slow one'.", incident: "sugar-cube" },
      { with: "discopus", kind: "friend", note: "They share a love of reflections." },
    ],
    idleLines: ["HONK.", "Zero to rude in four seconds.", "Wings are for corners."],
    demo: true,
  },
  {
    id: "frogburger", name: "Big Ribbit", fusion: "frog × cheeseburger", occupation: "Plaza greeter (self-appointed)",
    voice: "Warm, sticky, overfamiliar.", thought: "My lettuce is load-bearing.",
    sprite: "frogburger", heightWorld: 112, motion: "hop", speed: 80, home: "Slop City",
    relationships: [{ with: "discopus", kind: "friend", note: "Dances on Thursdays." }],
    idleLines: ["Extra pickles, no questions.", "Ribbit. With cheese.", "Hop carefully, I drip."],
    demo: true,
  },
  {
    id: "bananaffe", name: "Bananaffe", fusion: "giraffe × banana", occupation: "Lookout for the north road",
    voice: "Long pauses. Very long.", thought: "Peeling is a private matter.",
    sprite: "bananaffe", heightWorld: 158, motion: "shuffle", speed: 38, home: "Slop City",
    relationships: [{ with: "hippo", kind: "wary", note: "Hates being looked down on." }],
    idleLines: ["I can see your house. It is also a banana.", "Ripening. Do not rush me.", "Tall news travels slowly."],
    demo: true,
  },
  {
    id: "hippo", name: "Hippocrates", fusion: "hippo × cherub", occupation: "Air traffic (unsanctioned)",
    voice: "Gentle, airborne, unhurried.", thought: "Altitude is a state of mind.",
    sprite: "hippo", heightWorld: 92, motion: "hover", speed: 55, home: "The Mansion",
    relationships: [{ with: "bananaffe", kind: "wary", note: "Keeps flying past her face." }],
    idleLines: ["Flap. Flap. Pause. Flap.", "The view is mostly hats.", "Landing is optional."],
    demo: true,
  },
  {
    id: "discopus", name: "Discopus", fusion: "octopus × disco ball", occupation: "Plaza lighting and mood",
    voice: "Smooth. Narrates his own entrances.", thought: "Nobody leaves until the ball stops.",
    sprite: "discopus", heightWorld: 176, motion: "tentacles", speed: 34, home: "The Mansion",
    relationships: [
      { with: "frogburger", kind: "friend", note: "Thursday dance partner." },
      { with: "goosegt", kind: "friend", note: "Admires the paint job." },
    ],
    idleLines: ["Eight arms, one groove.", "Reflect responsibly.", "Spin is a verb."],
    demo: true,
  },
  {
    id: "cow", name: "The Cow", fusion: "cow × planet (resident since day one)", occupation: "Grazes the crown",
    voice: "Moo, mostly.", thought: "Grass. Then more grass.",
    sprite: "cow", heightWorld: 74, motion: "feet", speed: 20, home: "Slop City",
    relationships: [],
    idleLines: ["Moo.", "...", "Moo (thoughtful)."],
    demo: true,
  },
];

export const byId = (id: string) => RESIDENTS.find((r) => r.id === id);

export type Incident = { id: string; title: string; body: string; participants: string[]; place: string; demo: true };

export const INCIDENTS: Incident[] = [
  {
    id: "sugar-cube",
    title: "The Sugar Cube Incident",
    place: "West road, Slop City",
    participants: ["shrimplift", "goosegt", "toastcat"],
    body:
      "Shrimplift Romano was delivering a single sugar cube to Toasted Earl's breakfast stand when Goose GT pulled across both lanes of the west road and honked at it for eleven seconds. The cube survived. Shrimplift's left headlight has not spoken to anyone since, and Goose GT now takes the long way round the plaza every morning, just to be seen doing it.",
    demo: true,
  },
];
