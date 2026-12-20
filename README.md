# Slopworld

A persistent shared world where people invent photorealistic impossible creatures and watch them live. This repo currently holds the **Stage 1 visual proof** plus the core of the **Stage 2 interactive world** (one district: the Slop City plaza). See `PROGRESS.md`.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000 (works with no keys: seeded demo mode)
```

Handy URLs: `/?r=shrimplift` (open and follow a resident), `/?debug=1` (path/nav overlay; press **G** to toggle), `/?residents=200` (stress test).

## Scripts

| Command | What it does |
|---|---|
| `npm run typecheck` / `npm test` / `npm run lint` | TypeScript, Vitest unit tests, ESLint |
| `npm run build && npm start` | Production build and server |
| `npm run preview:build` | Single-file playable preview → `dist/preview/index.html` |
| `node scripts/screenshots.mjs [url]` | Desktop and phone screenshots → `docs/screens/` (needs Chrome; set `CHROME_PATH`) |
| `node scripts/perf.mjs [url]` | Frame rate at 3 / 30 / 200 residents |
| `python3 scripts/art/ground.py` | Repaints the ground and `walk.json` (run from an art work folder; see the script header) |

## Layout

```
app/                 Next.js App Router pages (/, /create)
src/world/           map + nav graph, camera, demo residents, sim, replay script, Pixi engine
src/ui/              React UI around the canvas (panel/sheet, feed, controls, list, dialogs)
public/art/          brand originals, ground tiles, resident cutouts, props
art/                 manifest.json (provenance, status, foot anchors), ART-REQUESTS.md
docs/                DECISIONS.md, screens/
preview/             standalone preview entry (esbuild)
reference/           the build brief and pack (not shipped)
```

## What needs keys

Nothing in the current build. OpenRouter (Stage 3/5), Supabase (Stage 4) and Solana (Stage 7) are listed in `.env.example` with empty values. Production transactions stay disabled until the decisions in `docs/DECISIONS.md` are made.
