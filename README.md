# YieldCalc — Crypto Staking & DeFi Yield Calculator

**[🚀 Open the live app → https://yieldcalc.tdx262.workers.dev](https://yieldcalc.tdx262.workers.dev)**

Compare crypto staking and DeFi pools, then see what your deposit could earn in seconds. YieldCalc is a **free crypto staking calculator** with **no signup, no wallet connection, and no intrusive ads** — just fresh APY and TVL data straight from [DeFiLlama](https://defillama.com/yields).

![YieldCalc Preview](public/screenshot.png)

## Key Features

- **Compound interest calculator** — model daily, monthly, or no compounding for any deposit and timeframe to estimate **liquidity pool returns** with a month-by-month breakdown.
- **Fresh APY & TVL every day** — rates come from the [DeFiLlama Yields API](https://yields.llama.fi/pools), so you're comparing current numbers, not last week's.
- **Filter by network** — Ethereum, Solana, Arbitrum, Base, BSC, and Polygon.
- **Instant token & protocol search** — find pools by ticker (ETH, SOL, USDC, and more) or protocol name.
- **Risk signals side by side** — base vs. reward APY, stablecoin or volatile asset, impermanent loss risk, and pool size (TVL).
- **A dedicated APY calculator for every pool** — clean, shareable URLs with a direct link to the pool on DeFiLlama.

## How to Use This APY Calculator

1. **Pick a network or search a token** — filter by Ethereum, Solana, Arbitrum, Base, BSC, or Polygon, or type a ticker like ETH, SOL, or USDC.
2. **Open a pool** — check its current APY, TVL, reward breakdown, and impermanent loss risk before committing funds.
3. **Set your amount and timeframe** — choose daily, monthly, or no compounding to see projected **liquidity pool returns** month by month.

Every pool page also includes a static yield table for $100, $1,000, $5,000, and $10,000 over 1, 6, and 12 months — no JavaScript required.

## What You Can Compare

- **Staking pools** — native and liquid staking for ETH, SOL, and other major assets.
- **Stablecoin yields** — compare stablecoin lending APY against volatile-asset pools side by side.
- **DeFi liquidity pools** — see base vs. reward APY and whether impermanent loss applies.
- **Pool size (TVL)** — check liquidity and depth before you deposit.

## Quick Answers

**Is YieldCalc free?** Yes. No signup, no wallet connection, no paid tiers, and no intrusive ads.

**Where do the APY numbers come from?** Straight from the public [DeFiLlama Yields API](https://yields.llama.fi/pools), refreshed every day.

**Are the estimates guaranteed?** No. Rates fluctuate and DeFi carries smart-contract, market, and impermanent loss risk — treat the numbers as a comparison tool, not financial advice.

---

## Self-Hosting & Architecture

A fully static [Astro](https://astro.build/) site that generates SEO calculator pages from a versioned JSON pool database. No server, no database, and no API key needed at build time; a daily GitHub Actions job refreshes the data and redeploys.

### How It Works

- **Cumulative pool database** (`src/data/pools-db.json`, committed to git) — new top pools are added over time, existing pools are refreshed with current APY/TVL.
- **Data pipeline** (`src/lib/defillama.ts` + `scripts/update-pools.mjs`):
  - fetches `https://yields.llama.fi/pools`
  - filters pools by `tvlUsd >= 100000`, `apy > 0.1 && apy <= 500`, `ilRisk`/`stablecoin` present
  - updates existing DB entries and adds new pools from the current top 400 by TVL
  - keeps slugs stable: `/staking/[symbol]-[chain]-[first6CharsOfPoolId]`
  - the site build reads the DB (no API call required during build)
- **Pool calculator page** (`/staking/[slug]`):
  - unique SEO meta tags (title, description, canonical, Open Graph)
  - JSON-LD (`SoftwareApplication`, `FAQPage`, `BreadcrumbList`)
  - interactive React calculator (`client:load`) with daily/monthly/no compounding
  - static HTML yield table (indexable without JS) for $100 / $1,000 / $5,000 / $10,000 over 1m / 6m / 1y
  - monetization placeholders (A-ADS banner slot) + CTA button linking directly to the pool page on DeFiLlama (`https://defillama.com/yields/pool/{pool.pool}`, opens in a new tab)
  - internal linking block: "Top Staking Pools on {chain}"
- **Home page catalog** with instant client-side search and network filters (Ethereum, Solana, Arbitrum, Base, BSC, Polygon).
- **SEO essentials**: sitemap via `@astrojs/sitemap`, `robots.txt` endpoint, canonical URLs, OG tags.
- **Daily automatic refresh** via GitHub Actions + Vercel Deploy Hook.

### Tech Stack

- [Astro](https://astro.build/) (static output)
- [Tailwind CSS](https://tailwindcss.com/) via `@astrojs/tailwind`
- [React](https://react.dev/) via `@astrojs/react` (calculator island)
- [@astrojs/sitemap](https://docs.astro.build/en/guides/integrations-guide/sitemap/)
- Self-hosted variable fonts: [Geist](https://fontsource.org/fonts/geist) (UI) + [Geist Mono](https://fontsource.org/fonts/geist-mono) (numbers/APY) via `@fontsource-variable`, configured in `tailwind.config.mjs` and `src/styles/global.css`
- DeFiLlama Yields API (no API key required)

### Project Structure

```text
.
├── .github/workflows/daily-rebuild.yml   # Daily cron + manual Vercel rebuild trigger
├── public/
│   ├── favicon.svg
│   └── og-default.svg
├── src/
│   ├── components/
│   │   ├── PoolCatalog.tsx               # Client-side search/filter catalog
│   │   └── StakingCalculator.tsx         # Interactive yield calculator (React)
│   ├── data/
│   │   └── pools-db.json                 # Cumulative pool DB (auto-updated, committed)
│   ├── layouts/
│   │   └── BaseLayout.astro              # SEO/meta layout
│   ├── lib/
│   │   └── defillama.ts                  # API fetch + cache + filtering + slugify
│   ├── pages/
│   │   ├── go/[slug].astro               # Outbound CTA placeholder page (noindex)
│   │   ├── staking/[slug].astro          # Programmatic SEO calculator pages
│   │   ├── index.astro                   # Home/catalog page
│   │   └── robots.txt.ts                 # robots.txt with sitemap URL
│   └── styles/
│       └── global.css
├── astro.config.mjs
├── tailwind.config.mjs
└── package.json
```

### Local Development

#### 1) Install dependencies

```bash
npm install
```

#### 2) Configure environment

Create a `.env` file (or set env vars in your shell/Vercel):

```bash
cp .env.example .env
```

Set your real production URL:

```env
PUBLIC_SITE_URL=https://your-domain.com
```

This URL is used for canonical links, Open Graph URLs, sitemap generation, and `robots.txt`.

#### 3) Run dev server

```bash
npm run dev
```

#### 4) Build for production

```bash
npm run build
npm run preview
```

The build reads `src/data/pools-db.json`. To refresh the data locally (update existing pools + add new top pools), run:

```bash
npm run update-pools
npm run build
```

### Deploy to Vercel

1. Push this repository to GitHub.
2. In [Vercel](https://vercel.com/), click **Add New... > Project** and import the repository.
3. Vercel should detect Astro automatically. Default settings are fine:
   - **Framework Preset:** Astro
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add an environment variable in Vercel:
   - `PUBLIC_SITE_URL` = `https://your-domain.com` (your real production domain)
5. Deploy.

### Daily Automatic APY Refresh (GitHub Actions)

The site is static, so APY data is refreshed by updating the committed pools DB and rebuilding.
The workflow `.github/workflows/daily-rebuild.yml` runs every day at **04:00 UTC** and can also be run manually. It:

- runs `npm run update-pools` (updates existing pools and adds new ones from the current top list)
- commits `src/data/pools-db.json` and pushes to the repo (if changed) — Vercel auto-deploys on push
- triggers the Vercel Deploy Hook as a fallback when there are no DB changes (if the secret is set)

#### Step 1 — Create a Deploy Hook in Vercel

1. Open your project in the Vercel dashboard.
2. Go to **Settings** → **Git** (section: *Deploy Hooks*).
3. Create a new Deploy Hook:
   - **Name:** `daily-defillama-rebuild` (or any name)
   - **Branch:** `main` (or the branch you deploy from)
4. Click **Create Hook** and copy the generated hook URL.
   It will look like: `https://api.vercel.com/v1/integrations/deploy/...`

> Treat this URL as a secret. Anyone with the hook URL can trigger deployments.

#### Step 2 — Add the hook URL to GitHub Secrets

1. Open your GitHub repository.
2. Go to **Settings** → **Secrets and variables** → **Actions**.
3. Click **New repository secret**.
4. Create a secret:
   - **Name:** `VERCEL_DEPLOY_HOOK`
   - **Secret:** *(paste the Vercel Deploy Hook URL)*
5. Save the secret.

#### Step 3 — Verify the workflow

1. Go to the **Actions** tab in your GitHub repository.
2. Open **"Daily rebuild (refresh DeFiLlama APY data)"**.
3. Click **Run workflow** (manual `workflow_dispatch`) to test.
4. Confirm the job succeeds and a new deployment appears in Vercel.

After that, the workflow will automatically update the pools DB and deploy every day at 04:00 UTC.

#### Avoiding conflicts with `src/data/pools-db.json`

`src/data/pools-db.json` is an **auto-updated file** (the daily workflow commits to it). To avoid merge conflicts:

- Do not edit `src/data/pools-db.json` manually.
- Before pushing local changes, sync with remote: `git pull --rebase`.
- If a conflict happens only in `src/data/pools-db.json`, do not merge it by hand. Take the remote version and regenerate it:

```bash
git checkout --theirs src/data/pools-db.json
npm run update-pools
git add src/data/pools-db.json
```

(The `update-pools` script is idempotent and will re-merge the latest API data on top of the DB.)

### Customization

- **Affiliate / referral links:** edit `src/pages/go/[slug].astro` to map pools/projects to your partner URLs.
- **Ad banner:** replace the `<!-- A-ADS BANNER PLACEHOLDER -->` block in `src/pages/staking/[slug].astro` with your ad network code.
- **Pool selection rules:** adjust filters in `scripts/update-pools.mjs` (and keep `src/lib/defillama.ts` fallback in sync if you use it) — `tvlUsd`, APY range, top N.
- **Chains in home filter:** update `FEATURED_CHAINS` in `src/components/PoolCatalog.tsx`.

### Disclaimer

- APY and TVL data come from DeFiLlama and may change at any time.
- Yield estimates are informational only and are **not financial advice**.
- Always verify protocol URLs, contracts, and risks before staking funds.
