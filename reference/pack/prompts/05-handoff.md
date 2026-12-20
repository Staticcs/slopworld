# 05 / Integration notes and final review prompts

## Provider setup

Claude, check the current linked documentation before coding against any provider. Use the OpenRouter image model catalog to select a supported model for square generation and reference edits. Try openai/gpt-image-2.6-sunburst for the visual proof if available and approved. Compare it with a faster supported model using the same three briefs. Review silhouette, identity consistency, edge quality, time and billed cost. Let the owner choose the winner. A current Flash-class text model with schema support is a reasonable starting point for ordinary interactions. Do not hardcode guesses about model availability or prices.

Keep OPENROUTER_API_KEY, text and image model IDs, Supabase server credentials, RPC secrets, job authentication, cost limits and launch configuration in server-only settings. Supply example variable names and explain which values can be public. Keep external jobs behind an explicit enable switch. Save generated assets in owned storage, record the provider and model version, and avoid depending on temporary download links. If reference edits are unavailable, preserve the portrait and queue an art request instead of inventing a new identity.

- [OpenRouter image generation and reference inputs](https://openrouter.ai/docs/guides/overview/multimodal/image-generation)
- [OpenRouter image model catalog](https://openrouter.ai/api/v1/images/models)
- [OpenAI image generation and editing](https://developers.openai.com/api/docs/guides/image-generation)
- [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Vercel scheduled jobs and concurrency](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)
- [Solana token concepts](https://solana.com/docs/core/tokens)
- [Raydium constant-product pool creation](https://docs.raydium.io/user-flows/create-cpmm-pool)

## If the site feels generic

> Open the actual website at desktop and phone widths. Take screenshots. Compare the first screen with the supplied banner and visual brief. Name the three most visible differences. Improve the terrain, scale, spacing and resident silhouettes first. Remove UI that competes with the scene. Keep the working routes and data. Show before and after screenshots with the same camera position. If a better asset is needed, write the exact replacement prompt and filename.

## If the images look like generic cartoons

> Inspect which references actually reach the character renderer. Keep the cartoon banner confined to environment and UI calls. Choose one failed resident. Rewrite its art brief around a plausible anatomical joint, one recognizable object, a mundane action and a real light source. Show the old and revised prompts side by side. Preserve every locked trait. Test only the approved revision within the configured budget. Compare the two images as large portraits and 64-pixel cutouts.

## If the map feels empty

> Follow one resident for five minutes. Log where it pauses, which goal it pursues, who responds, and what changes afterward. Add destination-driven movement, a visible reaction and a later callback to a past incident. Reduce repetitive chatter. Show me the same event in the map, both profiles and the history feed. Keep it grounded in persisted state.

## Final acceptance prompt

> Test the complete journey on a clean checkout. Start without provider keys in labeled demo mode. Create a shrimp, lock its claws, mutate its job, inspect its world cutout, simulate a launch, refresh, follow it, witness an encounter, open the linked story and return later to read the memory. Then run every configured integration test separately. Show any gaps between demo behavior and verified services. Include screenshots, exact commands, cost assumptions, missing assets and the production decisions I still need to make. Fix reproducible defects in scope. Do not count a mock as proof of live generation, a funded liquidity pool or a successful deployment.
