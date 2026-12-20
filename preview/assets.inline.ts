// Preview-only: same shape as assets.ts but with files inlined by esbuild's dataurl loader.
import g00 from "../public/art/map/slop-city-ground_0_0.webp";
import g10 from "../public/art/map/slop-city-ground_1_0.webp";
import g01 from "../public/art/map/slop-city-ground_0_1.webp";
import g11 from "../public/art/map/slop-city-ground_1_1.webp";
import shrimplift from "../public/art/residents/shrimplift/world.webp";
import toastcat from "../public/art/residents/toastcat/world.webp";
import goosegt from "../public/art/residents/goosegt/world.webp";
import frogburger from "../public/art/residents/frogburger/world.webp";
import bananaffe from "../public/art/residents/bananaffe/world.webp";
import hippo from "../public/art/residents/hippo/world.webp";
import discopus from "../public/art/residents/discopus/world.webp";
import cow from "../public/art/residents/cow/world.webp";
import sugarCube from "../public/art/props/sugar-cube.png";
import bridgeRail from "../public/art/props/bridge-rail-front.png";
import logo from "../public/art/brand/logo-192.webp";
import banner from "../public/art/brand/slopworld-banner.webp";
import portraitBackdrop from "../public/art/brand/portrait-backdrop.webp";

const residents: Record<string, string> = { shrimplift, toastcat, goosegt, frogburger, bananaffe, hippo, discopus, cow };
export const ASSETS = {
  ground: [[g00, g10], [g01, g11]],
  groundTile: { w: 1800, h: 1200 },
  resident: (sprite: string) => residents[sprite],
  sugarCube, bridgeRail, logo, banner, portraitBackdrop,
};
