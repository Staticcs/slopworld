// Bundles the world into one self-contained HTML file (dist/preview/index.html) with assets inlined.
// Links to /create are rewritten to an in-page note because the preview has no server routes.
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const swapAssets = {
  name: "swap-assets",
  setup(b) {
    b.onResolve({ filter: /world\/assets$|^\.\/assets$|^@\/world\/assets$/ }, (args) => {
      if (args.importer.includes(`${path.sep}preview${path.sep}`)) return;
      return { path: path.join(root, "preview/assets.inline.ts") };
    });
    b.onResolve({ filter: /^@\// }, (args) => ({ path: require_resolve(path.join(root, "src", args.path.slice(2))) }));
  },
};
function require_resolve(p) {
  for (const ext of ["", ".ts", ".tsx", "/index.ts"]) if (fs.existsSync(p + ext) && fs.statSync(p + ext).isFile()) return p + ext;
  return p;
}
const res = await build({
  entryPoints: [path.join(root, "preview/entry.tsx")],
  bundle: true, minify: true, format: "iife", write: false, outdir: "out",
  jsx: "automatic", target: "es2020", define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".webp": "dataurl", ".png": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".json": "json" },
  plugins: [swapAssets], logLevel: "warning",
});
const js = res.outputFiles.find((f) => f.path.endsWith(".js")).text;
const css = res.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#05070f"><title>Slopworld — Slop City (playable preview)</title><meta name="claude:search" content="A playable top-down world on the mossy crown of a pufferfish planet, where photoreal impossible creatures wander a cobbled plaza and act out a short scene about a sugar cube. Drag, pinch or scroll to move the camera and tap a creature to open its profile and follow it. Looks like a tilt-shift diorama game with speech bubbles."><style>${css}</style></head><body><div id="root"></div><script>${js.replace(/<\/script/g, "<\\/script")}</script></body></html>`;
fs.mkdirSync(path.join(root, "dist/preview"), { recursive: true });
fs.writeFileSync(path.join(root, "dist/preview/index.html"), html);
console.log("preview", (html.length / 1e6).toFixed(2), "MB");
