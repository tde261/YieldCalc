# AGENTS.md

Project-specific instructions for coding agents working in this repository.

## Project

- **YieldCalc**: Astro static site (Tailwind + React islands) that generates SEO pages for DeFi/staking pools.
- Data source: DeFiLlama Yields API (`https://yields.llama.fi/pools`).

## Key commands

- `npm run dev` — local dev server
- `npm run build` — production build (reads `src/data/pools-db.json`, no API fetch required)
- `npm run update-pools` — fetch DeFiLlama data and merge into `src/data/pools-db.json` (updates existing pools + adds new top pools)

## Pools DB rules (important)

- `src/data/pools-db.json` is an **auto-updated cumulative database** committed to git. **Do not hand-edit it.**
- When changing pool selection/normalization logic, keep `scripts/update-pools.mjs` and `src/lib/defillama.ts` consistent.
- Slugs must remain stable (they are SEO URLs). Never regenerate slugs for existing pool IDs.

## Safe git/push flow for agents

When the user asks to commit/push changes:

1. Check status: `git status` (never revert unrelated user changes).
2. Sync first to avoid conflicts with the daily auto-update bot:
   - `git pull --rebase`
3. If there is a conflict **only** in `src/data/pools-db.json`:
   - do **not** resolve manually;
   - run:
     - `git checkout --theirs src/data/pools-db.json` (or take the remote version)
     - `npm run update-pools`
     - `git add src/data/pools-db.json`
     - `git rebase --continue` (if rebasing)
4. If the user asked to refresh data, run `npm run update-pools` before committing.
5. Verify with `npm run build` when code/data affecting the build was changed.
6. Commit with a clear message; push only when the user asked to push.

## Deployment context

- Cloudflare Workers (static assets) deploys from GitHub (`npm run build`, output `dist`, config in `wrangler.jsonc`).
- `.github/workflows/daily-rebuild.yml` runs daily: updates `src/data/pools-db.json`, commits/pushes it, and triggers the Cloudflare deploy hook fallback when there are no changes.
- Do not rely on `.cache/` for persistent data (it is gitignored).
