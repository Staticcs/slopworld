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

## Token launch (Stage 7, all blocking for live launches)
9. Network, main coin mint address and decimals ($SLOP is a working ticker only).
10. Token supply and allocation per resident; mint and freeze authority policy; metadata mutability.
11. Launch fee (amount, recipient) and who supplies each side of the pool.
12. Pool venue (Raydium CPMM was suggested; still to be verified for a direct resident/main-coin pair) and initial ratio.
13. Liquidity ownership or lock policy; creator permissions.
14. Supported regions and legal/compliance review before any real-money flow.

## Product
15. Moderation policy owner and escalation contact.
16. Per-account and global AI spending caps (Stage 5).
