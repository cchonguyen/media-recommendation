# Project Overview (Owner's Manual)

## What This App Does
- A personal tracker and lifetime archive for movies, TV, books, games, podcasts and one-off videos or articles. You drop messy recommendations into one Google Doc (or send them from a phone shortcut). Every 15 minutes the app reads them, works out what each one is, and fills in release, streaming, length and review-score details a few items at a time. You manage everything at `media.charliechonguyen.com`: what you are on now, what is next, what you finished and how you rated it. You can build ranked lists and share them with a public link. A Google Sheet copy is refreshed nightly as a backup.

## Current Build Status
- **Live & Verified:** deployed on Cloudflare Workers at `media.charliechonguyen.com` (behind Cloudflare Access) since 2026-11-11. Every merge to `main` deploys through GitHub Actions; the latest Deploy run (2026-12-14) succeeded.
- **What is built:** the twelve original slices (intake, enrichment, Now & Next, library and archive, lists, public share page, Sheets backup, nightly grooming), the Harness UI kit (Stage 23), enrichment fixes for books, critic scores, games and availability (Slices 24 to 28), the design playbook refresh (square corners, cover art on every row, Compact/Comfortable toggle, save flash and arrival glow; Slices 29.1 to 29.3 and 29.120, PRs #119 and #121), cross-site write blocking and security headers (29.122), and a Claude parser for free-form intake lines (Slice 30, used only when `ANTHROPIC_API_KEY` is set, with Workers AI and Gemini behind it).
- **In Progress:** none.
- **Up Next:** nothing queued.
