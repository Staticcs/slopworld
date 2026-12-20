# Owner decisions

Nothing below has been decided for you. Items marked **blocking** stop the named stage from going live (demo mode keeps working).

## Art and brand
1. **Art direction.** The world is the photoreal crown of the pufferfish planet; cartoon environment style dropped (see `art/ART-REQUESTS.md`). Approve or redirect. *Blocks the art spend for Stages 2–3.*
2. **Primary colour.** Sun-flare orange with ink text (from your logo) instead of the brief's lime. Approve or change.
3. **Licence for the logo and banner** (and the resident cutouts derived from them): confirm you own them or have commercial rights.
4. **Image model and budget** for portraits/cutouts (the brief suggests trying `openai/gpt-image-2.6-sunburst` against a faster model). Set a dollar cap.

## Accounts (I need your go-ahead to create or connect any of these)
5. **GitHub**: repo name and owner/org; public or private. The repo is committed locally only, nothing pushed.
6. **Supabase**: an existing project, or a new one (possible cost). Region.
7. **Vercel**: team/project. No deployment has been made.
8. **OpenRouter**: API key goes in Vercel env / `.env.local`, never in chat.

## Token launch: decided by the owner (2026-12-20)
- Every slop is a **pump.fun coin paired to `9eiXpuW3pmUW581RpqYf2UnNGmpf3CqqZVtQoYn9pump`** (pump.fun Custom Pairs). This replaces the brief's Raydium CPMM plan.
- Creator fees go to the creator, paid in the main coin. **Slopworld takes no platform fee** (open question: do you want a fee or fee share?).
- No dev buy at launch (open question: offer an optional first buy in the main coin?).
- Main coin must be launched SOL-paired and not in Mayhem Mode to be eligible as a pair.

## Token launch (original brief items, superseded where noted)
9. Network, main coin mint address and decimals ($SLOP is a working ticker only).
10. Token supply and allocation per resident; mint and freeze authority policy; metadata mutability.
11. Launch fee (amount, recipient) and who supplies each side of the pool.
12. Pool venue (Raydium CPMM was suggested; still to be verified for a direct resident/main-coin pair) and initial ratio.
13. Liquidity ownership or lock policy; creator permissions.
14. Supported regions and legal/compliance review before any real-money flow.

## Product
15. Moderation policy owner and escalation contact.
16. Per-account and global AI spending caps (Stage 5).

## 2026-12-20 — 3D world
- Owner chose: real 3D models, made with fal.ai, on a little planet.
- OpenRouter has no usable image→3D model (shap-e is text-only and outputs .ply), so 3D goes through fal.ai's queue API with our own key; results are re-hosted in Supabase Storage so fal's temporary links never leak into the world.
- The 2D simulation stays the single source of truth; 3D is a view. This keeps replay determinism, tests, and the 2D fallback intact.
- Cutouts lean back toward an elevated camera (cylindrical billboard + lean) so they read well from above until their models arrive.
