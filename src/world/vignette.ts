// SEEDED DEMO REPLAY: "The Sugar Cube Incident". Times are seconds from the start of the replay.
// Every waypoint sits on paving or a path (checked in tests/world.test.ts).
export type Step =
  | { t: number; kind: "move"; actor: string; x: number; y: number; arrive: number }
  | { t: number; kind: "say"; actor: string; text: string; dur?: number }
  | { t: number; kind: "react"; actor: string; react: "surprise" | "shake" | "hop" }
  | { t: number; kind: "face"; actor: string; dir: 1 | -1 }
  | { t: number; kind: "carry"; actor: string; on: boolean; drop?: { x: number; y: number } }
  | { t: number; kind: "feed"; actor?: undefined; text: string; actors?: string[]; incident?: string }
  | { t: number; kind: "end"; actor?: undefined };

export const SUGAR_CUBE_SCRIPT: Step[] = [
  { t: 0, kind: "carry", actor: "shrimplift", on: true },
  { t: 0, kind: "face", actor: "toastcat", dir: -1 },
  { t: 0, kind: "move", actor: "shrimplift", x: 1290, y: 1228, arrive: 11 },
  { t: 0, kind: "move", actor: "goosegt", x: 2470, y: 1282, arrive: 4 },
  { t: 0.8, kind: "say", actor: "shrimplift", text: "One cube. Both tines. No sudden moves.", dur: 4 },
  { t: 1.6, kind: "feed", text: "Shrimplift Romano leaves the depot carrying one (1) sugar cube.", actors: ["shrimplift"], incident: "sugar-cube" },
  { t: 4.1, kind: "react", actor: "goosegt", react: "surprise" },
  { t: 4.2, kind: "say", actor: "goosegt", text: "HONK? Is that… a cube?", dur: 3.2 },
  { t: 4.4, kind: "feed", text: "Goose GT spots the cube from the bridge and turns around.", actors: ["goosegt"], incident: "sugar-cube" },
  { t: 4.6, kind: "move", actor: "goosegt", x: 1445, y: 1238, arrive: 10.4 },
  { t: 6.6, kind: "say", actor: "toastcat", text: "That cube was ordered in March.", dur: 3.6 },
  { t: 10.6, kind: "face", actor: "goosegt", dir: -1 },
  { t: 11.1, kind: "say", actor: "shrimplift", text: "Delivery is a sacred trust, goose.", dur: 3.4 },
  { t: 12.9, kind: "react", actor: "goosegt", react: "shake" },
  { t: 13.0, kind: "say", actor: "goosegt", text: "Finders keepers. Wheels keepers.", dur: 3.2 },
  { t: 14.8, kind: "react", actor: "toastcat", react: "hop" },
  { t: 14.9, kind: "say", actor: "toastcat", text: "Nobody touches the cube.", dur: 3.2 },
  { t: 15.1, kind: "feed", text: "Toasted Earl invokes the cube clause.", actors: ["toastcat", "goosegt"], incident: "sugar-cube" },
  { t: 16.8, kind: "say", actor: "goosegt", text: "…honk (quietly).", dur: 2.6 },
  { t: 17.2, kind: "move", actor: "goosegt", x: 1640, y: 760, arrive: 22 },
  { t: 17.6, kind: "feed", text: "Goose GT retreats up the north road, honking at a fence.", actors: ["goosegt"], incident: "sugar-cube" },
  { t: 18.0, kind: "move", actor: "shrimplift", x: 1478, y: 1236, arrive: 22 },
  { t: 22.2, kind: "carry", actor: "shrimplift", on: false, drop: { x: 1530, y: 1262 } },
  { t: 22.4, kind: "say", actor: "toastcat", text: "Perfect. Lightly sugared.", dur: 3.2 },
  { t: 22.6, kind: "feed", text: "Delivery complete. Shrimplift Romano and Goose GT: rivalry deepens.", actors: ["shrimplift", "goosegt"], incident: "sugar-cube" },
  { t: 24.2, kind: "say", actor: "shrimplift", text: "Signed, sealed, forklifted.", dur: 3 },
  { t: 27, kind: "end" },
];
