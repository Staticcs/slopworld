// Asset URLs. The standalone preview build swaps this module for assets.inline.ts (data URLs).
// Every entry is tracked in art/manifest.json with provenance and approval status.
const base = "/art";
export const ASSETS = {
  ground: [
    [`${base}/map/slop-city-ground_0_0.webp`, `${base}/map/slop-city-ground_1_0.webp`],
    [`${base}/map/slop-city-ground_0_1.webp`, `${base}/map/slop-city-ground_1_1.webp`],
  ],
  groundTile: { w: 1800, h: 1200 },
  resident: (sprite: string) => `${base}/residents/${sprite}/world.webp`,
  sugarCube: `${base}/props/sugar-cube.png`,
  bridgeRail: `${base}/props/bridge-rail-front.png`,
  logo: `${base}/brand/logo-192.webp`,
  banner: `${base}/brand/slopworld-banner.webp`,
  portraitBackdrop: `${base}/brand/portrait-backdrop.webp`,
};
