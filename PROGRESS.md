# Slopworld progress

**Resume:** read this file, `art/ART-REQUESTS.md`, `docs/DECISIONS.md` and the brief in `reference/` (keep it out of the shipped app). Re-run the checks under "Evidence", fix any gaps, then continue from the first unfinished stage.

_Last updated: 2026-12-20_

## Stage status

| # | Stage | Status |
|---|---|---|
| 1 | Prove the art direction | **Done, awaiting owner approval.** One plaza, eight residents, the encounter, follow mode, profile panel/sheet, Create button. Screenshots in `docs/screens/`. |
| 2 | Interactive world | **Partly done.** Plaza scene complete (see below). Still to do: six more districts and portals, a walkable-polygon *editor* (only a read-only debug overlay so far), door/spawn editing, The Factory entry flow. |
| 3 | Creation studio | **Working v1.** `/create`: Idea → AI character (`character-v1`, editable name/ticker/story) → photoreal transparent portrait (`gpt-image-2.6-sunburst`, max 3 per draft) shown at map size and as the coin image → review → launch. Durable caps: images $5/day and 4 per IP per day, text $2/day. Not yet: field locks, Mutate/Make It Worse, Slop Meter, the separate wide profile scene, accounts. |
| 4 | Persistence (Supabase) | **Started.** Project `slopworld` (ref `agzayhkypancsnmoguuu`, us-west-1). Schema v1 applied: every table in the brief, uniqueness constraints and RLS. Demo seed loaded (7 districts, 8 residents, 11 relationships, 1 incident, all `is_demo`). `/api/health` reports the connection. Still to do: auth, wallet challenge flow, storage policies, moderation tools, two-account tests. |
| 5 | Character lives (server sim) | Not started. The client sim is shaped for it: deterministic, fixed-step, script-driven. |
| 6 | Pages | Not started. |
| 7 | Token launch | **Built (pump.fun).** Owner chose pump.fun coins paired to main coin `9eiXpuW3pmUW581RpqYf2UnNGmpf3CqqZVtQoYn9pump` via pump.fun Custom Pairs (official `@pump-fun/pump-sdk` 4.3.1, `create_v2` with a pump-coin quote). The creator's wallet signs; the coin address is generated in the browser; the server simulates before signing, relays only an exact create (tested), verifies on-chain, then admits the resident. **Blocked on-chain:** as of 2026-12-20 the main-coin mint does not exist on mainnet, so `/api/pair` reports `waitingForMainCoin`. Launches switch on automatically once it's live (it must be SOL-paired and not Mayhem Mode). No real launch tested yet. |
| 8 | Vercel handoff | Partly done. Live on Vercel (production), Supabase connected. Remaining: auto-deploy integration, cron/jobs config, rollback guide, preview/production data separation. |

## Stage 2: what exists

- `/`: client-only PixiJS scene, mounted once and kept alive across panel changes.
- Layers: ground tiles → fx → shadows → depth-sorted actors (plus the bridge-rail occluder) → selection ring → debug.
- World coordinates throughout (`src/world/map.ts`). Walkable data is exported with the painting (`walk.json`), so the paths always match the pixels.
- Motion types: wheels, feet, hover, hop, shuffle and tentacles, with idle pauses, tweened turning, reactions (surprise/shake/hop), and shadows that follow the feet (hoverers cast a smaller, breathing shadow).
- Input: mouse drag, pinch, wheel (zooms around the cursor), keyboard (arrows/WASD, + −, 0, F, G, Esc), home, follow, `?r=<id>` deep links.
- At most 3 speech bubbles, collision-nudged HTML. Searchable HTML list of residents and events.
- Culling, `?residents=N` stress mode, `?debug=1` overlay (paths, nav graph, building lots, foot anchors, occluder line).
- Reduced motion: no bob/sway/particles, the camera snaps instead of easing.
- Ambient life: nav-graph wandering, lanes, giving way to others, keeping clear of the replay stage, relationship-aware chatter.

## Evidence (2026-12-20)

- `npm run typecheck`: pass. `npm test`: 14/14 pass. These cover walkable nodes and edges, every replay leg on paving, determinism, frame-rate independence, feet on paths over 5 simulated minutes, bubble cap, staging, camera bounds/zoom, and sprite anchors.
- `npm run build`: pass (Next 16.5.3, Turbopack). Browser console: no errors in any screenshot run.
- Screenshots: `docs/screens/desktop-*.jpg` (1440×900), `phone-*.jpg` (390×844 @2x), `residents-64px.jpg` (all eight read as animal plus object at 64 px; Bananaffe is the thinnest silhouette).
- Frame rate (`node scripts/perf.mjs`, headless Chrome, **software renderer, 2 CPU cores, no GPU**, so real devices will be faster; untested on hardware):

| Viewport | 3 | 30 | 200 residents |
|---|---|---|---|
| 1440×900 | 22 fps | 19 fps | 11–15 fps |
| 390×844 | 60 fps | 60 fps | 34–43 fps |

  Load to first frame: 2.2–3.2 s locally. The 200-resident simulation step costs < 4 ms/frame (unit test).

## Site polish (2026-12-20)

- `/docs` added (what it is, explore, create, launch, main coin with copy, fees, safety, FAQ, live launch status from `/api/pair`).
- Navigation simplified: World / Residents / Docs / Create on desktop and phone; dead "soon" links removed; one-time "tap a creature" hint; shorter feed.

## Connections (2026-12-20)

- **Supabase:** connected (project `slopworld`). strings-tonybot was paused at the owner's request to free a free-tier slot (restorable).
- **OpenRouter:** adapter + `/api/suggest` built (prompt `suggest-v1`, model `google/gemini-3.8-flash`, $2/day cap, 6 req/min/IP). Needs `OPENROUTER_API_KEY` set by the owner in Vercel. The key pasted in chat must be revoked.
- **GitHub:** pushed to `Staticcs/slopworld` (public), branch `main`.
- **Vercel:** project `slopworld` (`prj_6hujOwNc1YhEgZoKsE2j3woXajxu`, team Dev). Production at **https://slopverse.fun** (public; custom domain bypasses team auth) and slopworld-kappa.vercel.app (Vercel login). `/api/health` reports Supabase reachable (8 residents, 7 districts). Public env vars are set: mode, Supabase URL and publishable key, model, spend cap, jobs switch. `OPENROUTER_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` set by the owner (production, Sensitive); health reports OpenRouter active. Vercel's GitHub integration is installed, but the project still needs **Settings → Git → Connect** to Staticcs/slopworld before pushes auto-deploy.

## Needs from the owner

See `docs/DECISIONS.md`. In short: approve or redirect the art direction; pick the image model and budget; supply licence terms for the banner/logo; set up GitHub/Supabase/Vercel; and make all token decisions (Stage 7).

## 3D little planet (2026-12-20)
- The world is now 3D (Three.js): Slop City is wrapped onto the mossy crown of a pufferfish planet with glossy eyes, lips, fins, spines, an atmosphere, a dust ring, stars and a sun flare. Zoom out to orbit the whole planet; the opening shot flies in from space.
- The simulation is unchanged: 2D map coordinates are wrapped onto the sphere with an azimuthal-equidistant projection (`src/world3d/projection.ts`, unit-tested).
- Residents become real 3D models through fal.ai (Hunyuan3D v3 image→3D). Each model is simplified to ~24k triangles, textures to 1024 WebP, meshopt-compressed, stored in the `slop` bucket (`models/<slug>/…glb`). Until a model is ready the creature stands as a photo cutout that turns toward the camera.
- Jobs: `/api/models/tick` advances at most 3 jobs at once with a daily cap (`SLOP_3D_DAILY_CAP_USD`, default $10, estimate $0.525/model). It runs after each launch, from open world pages while models are pending, and from a daily Vercel cron.
- Fallback: `?2d=1` or no WebGL 2 → the flat 2D map. The single-file preview stays 2D.
- Owner action: add `FAL_KEY` (Sensitive) in Vercel. Without it the cutouts simply stay.
