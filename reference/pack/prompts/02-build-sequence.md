# 02 / Build prompts in execution order

Use these as consecutive tasks. At the end of each, run the relevant checks, save evidence of the result and record outstanding dependencies. Continue to other independent work if credentials are missing.

## Stage 1 • Prove the art direction

Inspect the project and supplied images. Create an asset manifest with source, license or provenance, approved version, dimensions, character ground point and placement. Make a visual prototype of the opening scene from the master brief. Use the central plaza, Shrimplift Romano, Capybarista and Roombaccoon from the art book. Include an encounter, follow mode, profile drawer and Create button. Present screenshots at 1440 × 900 and 390 × 844. Check every resident at normal zoom and at 64 pixels tall. Its animal and object must both read immediately.

If finished art is missing, produce an art request list with exact prompts, reference files and filenames. Use clearly labeled temporary assets in development. Keep the art replaceable through the manifest. Do not ship stand-ins as final illustrations or fabricate screenshots. No need to generate all districts to validate one plaza.

## Stage 2 • Build the interactive world

Set up a client-only PixiJS scene at /. Keep the scene mounted during panel changes. Separate ground, landmarks, walkable paths, foreground occlusion, residents, shadows and HTML overlays. Store positions in world coordinates. Make a simple editor or debug overlay to align walkable polygons, depth anchors, doorways and spawn locations to approved artwork. Sort by foot position, cull offscreen residents and cap simultaneous bubbles. Use different motion for wheels, feet, tails and hovering. Allow idle pauses, turning and reactions. Add mouse drag, pinch, wheel, keyboard, reset, follow and URL links to a selected character.

Place seven districts around a connected map. Start at Slop City. New residents enter through The Factory. The Trenches hosts rivalries, Slop Prison hosts short fictional sentences, The Mansion hosts parties, The Void changes one rule temporarily, and The Graveyard preserves dormant residents and their history. Keep stories reversible. A simulation event must never delete a user's asset.

Test with three, thirty and two hundred simulated residents. Record frame rate and loading behavior on the available devices. Verify the camera stays within bounds, a tap opens the correct profile, feet stay on paths and foreground art hides the right body parts.

## Stage 3 • Build the creation studio

At /create, use a large image preview beside the controls on desktop and an image-first stacked flow on mobile. Start with “What should exist that absolutely shouldn't?” Offer three specific suggestions and a prominent Surprise Me button. Steps are Idea → Look → Personality → Review → Launch. Allow Back and Save Draft throughout.

Give users fields for creature, object, occupation, personality, ability and weakness. Add field locks, individual rerolls, Mutate, Make It Worse and a 0–100 Slop Meter. Changing the meter updates a text preview. Image generation only happens on explicit request. Keep the previous result after a failure and let users restore a favorite.

Use the runtime prompts to write the concept and visual description. Generate one square portrait first. Approve it, record a compact identity description and derive the transparent world cutout from its pixels or a referenced edit. Create the wide profile scene after approval. Show the cutout at actual map size before the user confirms. Let users redo an individual asset without losing the others. Changing an identity-defining feature marks dependent assets stale. Names, ticker suggestions and backstories remain editable before launch.

Show queued, rendering, checking, ready, declined, retryable failure and budget-exhausted states. Persist job IDs across reloads. Two clicks on the same submission should produce one job. Verify locks survive a reroll, cancellations preserve the draft and stale generations never overwrite a newer selection.

## Stage 4 • Make the shared world persistent

Provide migrations and seed data for users, verified wallets, drafts and versions, residents, assets, generation jobs, usage reservations, locations, encounters, relationships, memories, world events, articles, follows, reports, launches, transaction steps, pools and market observations. Use constraints to prevent duplicate jobs, launches, admissions and event applications. Separate private creator data from public views. Maintain original asset versions and durable URLs for approved public metadata.

Implement sign-in and wallet ownership verification with expiring single-use challenges bound to domain, session, network and address. Apply row-level security and storage policies. Validate uploads, text lengths and server permissions. Only trusted workers write canonical events, admission status or verified market records. Provide content review, block/report, rate limits, a moderation queue and a way to hide material from the app. Explain the limits of removal for public blockchain records before launch.

Use two independent test accounts. Verify private drafts and files cannot cross accounts, a replayed challenge fails, and both browsers observe the same public encounter after reconnecting. Document all policies and seed/reset commands.

## Stage 5 • Give characters lives

Implement a persistent simulation driven by scheduled jobs even when nobody is watching. Advance movement and routine choices with cheap rules. Select encounters using proximity, current goals, previous relationships, cooldowns and novelty. Persist decisions before sending updates. Use an expiring claim per job, retries with backoff, idempotent event IDs and a catch-up limit after downtime. Keep jobs short enough for the actual hosting plan. Use a durable external or database worker if the available scheduler is too infrequent.

One structured model call can write a short encounter for multiple characters. Validate allowed actions and IDs. The server applies bounded effects and records the event, then updates relationships and memories. Store a few important facts and a short rolling summary. Never feed the model the complete history for every tick. Cap spending per account and globally. Fall back to simple contextual lines when AI is unavailable.

Simulate a day with the browser closed, reopen the world and show “While you were away.” Test a repeated job, a provider outage, delayed events and a rivalry that changes a later encounter. Keep narrative time separate from client frame rate.

## Stage 6 • Complete the pages

Build these connected routes with working filters, shareable links, loading, empty, error and mobile states.

| Route | What visitors can do |
|---|---|
| /discover | Browse portraits by newest, most discussed, strangest and district. Save a favorite and jump to its map position. |
| /character/[id] | See the cover, portrait, story, current thought, verified identity, relationships, recent activity, token details and Follow in World. |
| /my-slop | Resume a draft, review launch progress, inspect owned characters, follow friends and catch up on missed events. |
| /news and /news/[id] | Read an illustrated in-world paper. Every story links to source events, characters and locations. Label fictional reporting. |
| /history | Scrub a dated timeline, filter by district and replay a recorded encounter. |
| /leaderboard | Rank residents by distinct interactions, friendships, rivalries and creative achievements. Explain scoring and filter repeated spam. |
| /markets | Search verified pairs by mint or name, view real liquidity, volume and price in the main coin with source and timestamp. Mark stale or missing data. |
| /launch/[id] | Review exact terms, preview transaction effects, track signatures and safely resume after a failed step. |
| /settings | Manage account, connected wallet, notifications and blocked content. |

Write specific copy. A good headline is “City council returns missing bridge after discovering it was a shrimp’s parking space.” Avoid filler, fabricated activity counters or invented trades. Open an article, visit a participant, follow it on the map, and return to the same article without losing context.

## Stage 7 • Add the token launch flow

Implement a separate demo adapter first. Then prepare a Solana test integration using current official SDKs and a supported pool venue. Evaluate a constant-product pool such as Raydium CPMM for a direct resident-token/main-coin pair. Check network support, mint compatibility, fee tiers and actual pool requirements before choosing a venue. Use an isolated local test or fixture for unsupported portions and mark those portions unverified.

Create a decision sheet for the owner. Include network, main mint and decimals, token supply and allocation, mint and freeze authorities, metadata mutability, launch fee, who supplies both assets, initial ratio, liquidity ownership or lock policy, creator permissions, supported regions and release review. Leave unknown production choices unset. Never substitute a SOL pair or a ticker link for a direct main-coin pool.

Implement a resumable launch record. Track draft approval, metadata storage, wallet review, mint confirmation, pool funding, pool verification and world admission. Group operations only where the venue supports it. Before each signature, show network, mints, amounts, fees, recipients, authorities, liquidity disposition and any irreversible steps. Use exact base units. Use the user's wallet to sign. No seed phrases, hidden signatures, unattended transfers or real-money AI actions.

After a timeout or rejection, reconcile on-chain state before offering a retry. Verify program ownership, mint addresses in either pool order, reserves, expected network and transaction status from trusted data. A confirmed mint with a failed pool stays pending and resumable. Publish only once. Test a wrong main mint, unsupported token, rejected signature, duplicate callback, failed funding and successful recovery. Keep production transactions disabled until explicitly configured, reviewed and approved.

## Stage 8 • Prepare the Vercel handoff

Provide a clean local start command, .env.example with empty secret values, database setup, art import steps, job runner configuration, cost caps, test commands, rollback instructions and deployment guide. Separate development, preview and production data. Protect scheduled endpoints, handle overlapping invocations, and ensure jobs can reconcile after interruption. Document which features work without provider keys.

Run formatting, lint, type checking, automated tests, production build, route smoke tests and browser checks at desktop and phone sizes. Check keyboard navigation, reduced motion, empty states, failed image generation and network recovery. Inspect the final map for cropped subjects, foggy edges, hidden controls or excessive repetition. Report results as passed, failed or untested. Provide screenshots and a short list of remaining owner decisions. Prepare the repository for Git and Vercel. Publish only when separately authorized.
