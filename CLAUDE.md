# Project Context & Harness Dispatcher

@.claude/harness-rules.md
@.claude/project-rules.md

## Project
- Personal Media Recommendation Tracker & Archive (IDEA-003). Full contract: `.spec/SYSTEM_SPEC.md`.
- Stack: Cloudflare Workers Free (TypeScript, ESM, cron), D1 via Drizzle ORM, Hono with `hono/jsx`, Google Docs and Sheets REST, intake parsing by Claude (optional, via AI Gateway) then Workers AI then Gemini Flash, TMDB, OMDb, IGDB, Google Books, iTunes.
- Deploys run only in GitHub Actions on merge to `main` (`.github/workflows/deploy.yml`). Never run `wrangler deploy` locally.

## Work Mode
- Default is **Manager Mode** (`"workMode": "manager"` in `.spec/harness.json`): with no `[IN_PROGRESS]` slice, an edit outside `.spec/` raises a plan-lock warning. Open a slice first with `/spec`, `/quick-fix` or `node .harness/scripts/start-slice.mjs --adhoc`.
- `"workMode": "vibe"` turns the plan lock off for this project.
- One `[IN_PROGRESS]` line = **Slice Mode**: an edit outside that slice's target files raises a scope warning, and `finish-slice.mjs` records it in a `Scope-Widened:` trailer.

## Project-Specific Commands
- Typecheck: `npm run typecheck --silent`
- Unit tests: `npm test --silent`
- Lint: `npm run lint --if-present --silent`
- New migration after a schema change: `npm run db:generate`
