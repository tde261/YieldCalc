import fs from 'node:fs';
import path from 'node:path';
import { formatProjectName } from './format';

export { formatProjectName };

export interface DefiLlamaPool {
  pool: string;
  chain: string;
  project: string;
  symbol: string;
  tvlUsd: number;
  apy: number | null;
  apyBase: number | null;
  apyReward: number | null;
  ilRisk?: string;
  stablecoin?: boolean;
  exposure?: string;
  poolMeta?: string | null;
  underlyingTokens?: string[] | null;
  outlier?: boolean;
  count?: number | null;
}

export interface Pool {
  id: string;
  slug: string;
  symbol: string;
  chain: string;
  project: string;
  tvlUsd: number;
  apy: number;
  apyBase: number | null;
  apyReward: number | null;
  ilRisk: string;
  stablecoin: boolean;
  poolMeta: string | null;
}

interface DefiLlamaResponse {
  status: string;
  data: DefiLlamaPool[];
}

const API_URL = 'https://yields.llama.fi/pools';
const DB_FILE = path.resolve(process.cwd(), 'src/data/pools-db.json');
const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'defillama-pools.json');
const TOP_N = 400;

// In-memory cache so we never re-read/re-fetch within the same build process.
let memoryCache: Pool[] | null = null;

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildPoolSlug(pool: Pick<DefiLlamaPool, 'symbol' | 'chain' | 'pool'>): string {
  const symbol = slugify(pool.symbol) || 'pool';
  const chain = slugify(pool.chain) || 'chain';
  const idPart = pool.pool.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toLowerCase() || 'id';
  return `${symbol}-${chain}-${idPart}`;
}

function isValidPool(pool: DefiLlamaPool): pool is DefiLlamaPool & { apy: number } {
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

function normalizePool(pool: DefiLlamaPool & { apy: number }): Pool {
  return {
    id: pool.pool,
    slug: buildPoolSlug(pool),
    symbol: pool.symbol.trim(),
    chain: pool.chain.trim(),
    project: pool.project.trim(),
    tvlUsd: pool.tvlUsd,
    apy: pool.apy,
    apyBase: typeof pool.apyBase === 'number' && Number.isFinite(pool.apyBase) ? pool.apyBase : null,
    apyReward: typeof pool.apyReward === 'number' && Number.isFinite(pool.apyReward) ? pool.apyReward : null,
    ilRisk: typeof pool.ilRisk === 'string' ? pool.ilRisk : 'unknown',
    stablecoin: pool.stablecoin === true,
    poolMeta: typeof pool.poolMeta === 'string' ? pool.poolMeta : null,
  };
}

function ensureUniqueSlugs(pools: Pool[]): void {
  const seen = new Map<string, number>();
  for (const pool of pools) {
    const base = pool.slug || buildPoolSlug({ symbol: pool.symbol, chain: pool.chain, pool: pool.id });
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    if (count === 0) {
      pool.slug = base;
    } else {
      const suffix = pool.id.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toLowerCase() || String(count);
      pool.slug = `${base}-${suffix}`;
    }
  }
}

function readJsonArray(file: string): unknown[] | null {
  try {
    if (!fs.existsSync(file)) return null;
    const raw = fs.readFileSync(file, 'utf-8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

function coerceDbPool(value: unknown): Pool | null {
  if (!value || typeof value !== 'object') return null;
  const p = value as Record<string, unknown>;
  if (typeof p.id !== 'string' || !p.id) return null;
  if (typeof p.slug !== 'string' || !p.slug) return null;
  if (typeof p.symbol !== 'string' || !p.symbol) return null;
  if (typeof p.chain !== 'string' || !p.chain) return null;
  if (typeof p.project !== 'string' || !p.project) return null;
  if (typeof p.tvlUsd !== 'number' || !Number.isFinite(p.tvlUsd)) return null;
  if (typeof p.apy !== 'number' || !Number.isFinite(p.apy)) return null;
  return {
    id: p.id,
    slug: p.slug,
    symbol: p.symbol,
    chain: p.chain,
    project: p.project,
    tvlUsd: p.tvlUsd,
    apy: p.apy,
    apyBase: typeof p.apyBase === 'number' && Number.isFinite(p.apyBase) ? p.apyBase : null,
    apyReward: typeof p.apyReward === 'number' && Number.isFinite(p.apyReward) ? p.apyReward : null,
    ilRisk: typeof p.ilRisk === 'string' ? p.ilRisk : 'unknown',
    stablecoin: p.stablecoin === true,
    poolMeta: typeof p.poolMeta === 'string' ? p.poolMeta : null,
  };
}

function readPoolsDb(): Pool[] | null {
  const rows = readJsonArray(DB_FILE);
  if (!rows) return null;
  const pools = rows.map(coerceDbPool).filter((p): p is Pool => p !== null);
  if (pools.length === 0) return null;
  ensureUniqueSlugs(pools);
  pools.sort((a, b) => b.tvlUsd - a.tvlUsd);
  return pools;
}

function ensureCacheDir(): void {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

function writeCache(pools: Pool[]): void {
  try {
    ensureCacheDir();
    fs.writeFileSync(CACHE_FILE, JSON.stringify(pools), 'utf-8');
  } catch (err) {
    console.warn('[defillama] Failed to write cache file:', err);
  }
}

async function fetchPoolsFromApi(): Promise<DefiLlamaPool[]> {
  const response = await fetch(API_URL, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'YieldCalc/1.0 (static build)',
    },
  });

  if (!response.ok) {
    throw new Error(`DeFiLlama API request failed: ${response.status} ${response.statusText}`);
  }

  const json = (await response.json()) as DefiLlamaResponse;
  if (!json || !Array.isArray(json.data)) {
    throw new Error('DeFiLlama API response has unexpected shape (missing data array).');
  }

  return json.data;
}

async function fetchTopPoolsFallback(): Promise<Pool[]> {
  console.log('[defillama] DB not found, fetching pools from DeFiLlama API...');
  const rawPools = await fetchPoolsFromApi();
  const pools = rawPools
    .filter(isValidPool)
    .sort((a, b) => b.tvlUsd - a.tvlUsd)
    .slice(0, TOP_N)
    .map(normalizePool);

  ensureUniqueSlugs(pools);
  console.log(`[defillama] Prepared ${pools.length} pools (from ${rawPools.length} raw).`);
  writeCache(pools);
  return pools;
}

/**
 * Returns the cumulative pools database.
 * Source of truth: src/data/pools-db.json (versioned in git, updated by scripts/update-pools.mjs).
 * Falls back to a live API fetch only when the DB file is missing (bootstrap).
 */
export async function getPools(): Promise<Pool[]> {
  if (memoryCache) return memoryCache;

  const dbPools = readPoolsDb();
  if (dbPools) {
    console.log(`[defillama] Loaded ${dbPools.length} pools from src/data/pools-db.json.`);
    memoryCache = dbPools;
    return dbPools;
  }

  // Bootstrap fallback: keep builds working before the DB is generated.
  const fallback = await fetchTopPoolsFallback();
  memoryCache = fallback;
  return fallback;
}

/**
 * Direct DeFiLlama pool page URL.
 * Built strictly from the full `pool` field (stored as `id` on the normalized Pool).
 */
export function getPoolPageUrl(pool: Pick<Pool, 'id'>): string {
  const id = pool.id.replace(/^\/+/, '');
  return `https://defillama.com/yields/pool/${id}`;
}

export function getPoolsByChain(pools: Pool[]): Map<string, Pool[]> {
  const map = new Map<string, Pool[]>();
  for (const pool of pools) {
    const list = map.get(pool.chain) ?? [];
    list.push(pool);
    map.set(pool.chain, list);
  }
  return map;
}

export function getRelatedPools(allPools: Pool[], current: Pool, limit = 6): Pool[] {
  const sameChain = allPools.filter((p) => p.chain === current.chain && p.id !== current.id);
  if (sameChain.length >= limit) return sameChain.slice(0, limit);
  const fallback = allPools.filter((p) => p.id !== current.id && p.chain !== current.chain);
  return [...sameChain, ...fallback].slice(0, limit);
}

export function formatUsd(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

export function formatApy(value: number): string {
  return `${value.toFixed(2)}%`;
}

export function formatPercent(value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}
