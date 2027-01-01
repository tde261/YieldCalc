import fs from 'node:fs';
import path from 'node:path';

const API_URL = 'https://yields.llama.fi/pools';
const DB_FILE = path.resolve(process.cwd(), 'src/data/pools-db.json');
const TOP_N = 400;

function slugify(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildPoolSlug(pool) {
  const symbol = slugify(pool.symbol) || 'pool';
  const chain = slugify(pool.chain) || 'chain';
  const idPart = String(pool.pool).replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toLowerCase() || 'id';
  return `${symbol}-${chain}-${idPart}`;
}

function isValidPool(pool) {
  if (!pool || typeof pool !== 'object') return false;
  if (typeof pool.pool !== 'string' || !pool.pool) return false;
  if (typeof pool.symbol !== 'string' || !pool.symbol) return false;
  if (typeof pool.chain !== 'string' || !pool.chain) return false;
  if (typeof pool.project !== 'string' || !pool.project) return false;
  if (typeof pool.tvlUsd !== 'number' || !Number.isFinite(pool.tvlUsd)) return false;
  if (typeof pool.apy !== 'number' || !Number.isFinite(pool.apy)) return false;
  if (pool.tvlUsd < 100000) return false;
  if (pool.apy <= 0.1 || pool.apy > 500) return false;
  if (pool.outlier === true) return false;
  // Pools with too few observations often contain bogus TVL/APY data (e.g. broken DEX feeds).
  if (typeof pool.count === 'number' && pool.count < 3) return false;
  const hasIlRisk = pool.ilRisk !== undefined && pool.ilRisk !== null && String(pool.ilRisk).length > 0;
  const hasStablecoin = typeof pool.stablecoin === 'boolean';
  if (!hasIlRisk && !hasStablecoin) return false;
  return true;
}

function normalizePool(pool) {
  return {
    id: pool.pool,
    slug: buildPoolSlug(pool),
    symbol: String(pool.symbol).trim(),
    chain: String(pool.chain).trim(),
    project: String(pool.project).trim(),
    tvlUsd: pool.tvlUsd,
    apy: pool.apy,
    apyBase: typeof pool.apyBase === 'number' && Number.isFinite(pool.apyBase) ? pool.apyBase : null,
    apyReward: typeof pool.apyReward === 'number' && Number.isFinite(pool.apyReward) ? pool.apyReward : null,
    ilRisk: typeof pool.ilRisk === 'string' ? pool.ilRisk : 'unknown',
    stablecoin: pool.stablecoin === true,
    poolMeta: typeof pool.poolMeta === 'string' ? pool.poolMeta : null,
  };
}

function readDb() {
  if (!fs.existsSync(DB_FILE)) return [];
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => p && typeof p === 'object' && typeof p.id === 'string' && typeof p.slug === 'string');
  } catch (err) {
    throw new Error(`Failed to read DB file ${DB_FILE}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function ensureUniqueSlugs(pools) {
  const seen = new Map();
  for (const pool of pools) {
    const base = pool.slug || buildPoolSlug(pool);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    if (count === 0) {
      pool.slug = base;
    } else {
      const suffix = String(pool.id).replace(/[^a-zA-Z0-9]/g, '').slice(-4).toLowerCase() || String(count);
      pool.slug = `${base}-${suffix}`;
    }
  }
}

async function fetchPools() {
  const response = await fetch(API_URL, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'YieldCalc/1.0 (pool-db-update)',
    },
  });
  if (!response.ok) {
    throw new Error(`DeFiLlama API request failed: ${response.status} ${response.statusText}`);
  }
  const json = await response.json();
  if (!json || !Array.isArray(json.data)) {
    throw new Error('DeFiLlama API response has unexpected shape (missing data array).');
  }
  return json.data;
}

async function main() {
  console.log('[pools-db] Fetching pools from DeFiLlama...');
  const rawPools = await fetchPools();
  console.log(`[pools-db] Fetched ${rawPools.length} raw pools.`);

  // Map of ALL raw pools by id (used to refresh existing DB entries even if they fell out of top).
  const rawById = new Map();
  for (const p of rawPools) {
    if (p && typeof p.pool === 'string') rawById.set(p.pool, p);
  }

  const db = readDb();
  const dbById = new Map(db.map((p) => [p.id, p]));

  let updated = 0;
  let added = 0;
  let removed = 0;

  // 1) Refresh existing entries with latest API data (keep slug stable).
  // Drop entries that are no longer in the API or no longer pass validation (prevents broken DeFiLlama links / bogus data).
  const kept = [];
  for (const entry of db) {
    const raw = rawById.get(entry.id);
    if (!raw || !isValidPool(raw)) {
      removed++;
      continue;
    }
    // Update fields from the latest API snapshot. Keep the existing slug.
    const prevSlug = entry.slug;
    const apy =
      typeof raw.apy === 'number' && Number.isFinite(raw.apy) && raw.apy > 0
        ? raw.apy
        : entry.apy;
    const tvlUsd =
      typeof raw.tvlUsd === 'number' && Number.isFinite(raw.tvlUsd) && raw.tvlUsd >= 0
        ? raw.tvlUsd
        : entry.tvlUsd;

    const next = normalizePool({
      ...raw,
      apy,
      tvlUsd,
      symbol: typeof raw.symbol === 'string' && raw.symbol ? raw.symbol : entry.symbol,
      chain: typeof raw.chain === 'string' && raw.chain ? raw.chain : entry.chain,
      project: typeof raw.project === 'string' && raw.project ? raw.project : entry.project,
      // If the API entry no longer has ilRisk/stablecoin (rare), keep previous flags.
      ilRisk: raw.ilRisk ?? entry.ilRisk,
      stablecoin: typeof raw.stablecoin === 'boolean' ? raw.stablecoin : entry.stablecoin,
      poolMeta: typeof raw.poolMeta === 'string' ? raw.poolMeta : entry.poolMeta ?? null,
    });
    next.slug = prevSlug;
    // Detect changes (simple shallow compare on meaningful fields)
    const changed =
      entry.symbol !== next.symbol ||
      entry.chain !== next.chain ||
      entry.project !== next.project ||
      entry.tvlUsd !== next.tvlUsd ||
      entry.apy !== next.apy ||
      entry.apyBase !== next.apyBase ||
      entry.apyReward !== next.apyReward ||
      entry.ilRisk !== next.ilRisk ||
      entry.stablecoin !== next.stablecoin ||
      entry.poolMeta !== next.poolMeta;
    Object.assign(entry, next);
    if (changed) updated++;
    kept.push(entry);
  }
  db.length = 0;
  db.push(...kept);

  // 2) Add new pools from today's filtered top N that are not in DB yet.
  const topCandidates = rawPools
    .filter(isValidPool)
    .sort((a, b) => b.tvlUsd - a.tvlUsd)
    .slice(0, TOP_N)
    .map(normalizePool);

  for (const candidate of topCandidates) {
    if (dbById.has(candidate.id)) continue;
    // Ensure slug doesn't collide with an existing slug (different pool id).
    const existingSlugs = new Set(db.map((p) => p.slug));
    if (existingSlugs.has(candidate.slug)) {
      const suffix = candidate.id.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toLowerCase() || 'x';
      candidate.slug = `${candidate.slug}-${suffix}`;
    }
    db.push(candidate);
    dbById.set(candidate.id, candidate);
    added++;
  }

  // 3) Ensure uniqueness and stable ordering (by TVL desc) for readability.
  ensureUniqueSlugs(db);
  db.sort((a, b) => (b.tvlUsd || 0) - (a.tvlUsd || 0));

  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2) + '\n', 'utf-8');

  console.log(`[pools-db] Done. total=${db.length} added=${added} updated=${updated} removed=${removed}`);
  console.log(`[pools-db] Wrote ${DB_FILE}`);
}

main().catch((err) => {
  console.error('[pools-db] Error:', err);
  process.exit(1);
});
