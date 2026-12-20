# 01 / Master prompt for Claude

Build **Slopworld**, a persistent shared world where people invent photorealistic absurd creatures, create a token for each one paired with the main coin, then watch the creatures develop lives of their own. A first-time visitor should be able to see something funny happen in ten seconds without connecting a wallet. A returning creator should be able to answer “What did mine do while I was gone?”

## The first ten seconds

Open directly on a living street at the junction of a pink river and a lime waterfall. A shrimp with forklift claws is easing a single sugar cube toward a capybara espresso machine. A raccoon vacuum visibly changes course to intercept it. Tap the shrimp and the camera follows it. Its card shows its name, a current thought, a relationship and a button to read the incident that started this feud. “Create Slop” is always within reach.

Use this as a seeded demo vignette. In production, open on a genuine recent encounter or an active district. Distinguish a replay from an event occurring now. Give the world visual breathing room even during crowded events.

## Creative direction

Read the supplied square logo and wide banner as the visual reference for the illustrated environment. The lime drips, cream four-point stars, ink contours, cobalt terrain and pink waterways belong in the scenery. Residents look like real, impossible animals photographed in ordinary places. This collision is the joke. Keep the original logo and banner intact. Put the banner on the creation or welcome screen. A playable overhead map needs its own perspective and open streets.

Use midnight plum #100426, electric blue #006CFF, lime #ACFF00, bubblegum #FF3285, warm cream #FFF5DB and ink #090712 as starting colors. Use lime with ink text for the primary action. Pick a chunky rounded display face and a legible sans for small text. Keep quotes short enough to read before a character moves away.

- Desktop layout uses a compact brand and navigation strip above an edge-to-edge world. A small floating incident feed can collapse. Clicking a resident opens a narrow panel while the world stays visible. Put zoom, home and follow controls in thumb-sized buttons.
- On phones, use World, Create, Discover and More in the lower navigation. Open profiles and events in a draggable sheet. Keep the subject above the sheet. Support tap targets of at least 44 CSS pixels, safe areas, one-handed navigation, keyboard access and reduced motion.
- Keep most of the viewport available for art. Avoid a marketing hero, stacks of identical cards, generic gradients, perpetual glowing panels, emoji placeholders, sprawling dashboards and financial charts on the homepage.
- Spend visual detail on the places residents visit. Use a consistent camera angle, ground contact and scale. Shadows follow the feet. Speech bubbles avoid collisions. Provide a searchable HTML list of residents and events alongside the canvas.

## Product rules

1. Visitors can explore, follow the camera and read public stories without a wallet. Creators can play with ideas before signing in. Validate ownership before paid generation or launch.
2. Let users keep drafts, lock features, compare previews and approve a character's look before committing to a launch. Reserve generation budget before each paid call. Show the real cost or credit requirement first.
3. The public world admits one resident per verified launch. A draft stays private. In clearly marked demo mode, allow a simulated launch without a wallet or funds. Demo data must never enter live feeds or market tables.
4. A character's memories, friendships and notoriety follow its actions. Keep them independent of token prices. Characters cannot access wallets, execute trades, transfer assets or issue financial advice.
5. Preserve a chronological chain from interaction to memory to news item to profile. If a resident opens a café today, tomorrow's visitors can find the café, read what happened and see who refuses to return.
6. Use the working ticker $SLOP only as display copy until an exact network and mint are configured. A real pair requires verification of both token mints and the actual funded pool. Never infer a token's identity from a name.

## Technical direction

Use a single Git repository, Next.js App Router, TypeScript, PixiJS for the world, Supabase Postgres, Auth, Storage and Realtime, server-side OpenRouter calls, Solana integration and a Vercel-compatible web app. Preserve equivalent existing project choices where sensible. Keep art generation, world state and transactions behind separate adapters. Use a durable job queue and bounded workers. The client renders motion between server events. Never run the entire simulation in a visitor's tab.

Record setup, tests, provider configuration, outstanding art and release decisions in the repo. Pick compatible versions from current official docs and commit a lockfile locally if authorized. No secrets in chat, browser bundles, Git or log output. Treat prompts, saved memories and model outputs as untrusted content.
