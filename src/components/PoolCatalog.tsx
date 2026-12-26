import { useDeferredValue, useEffect, useMemo, useState } from 'react';

export interface CatalogPool {
  slug: string;
  symbol: string;
  chain: string;
  project: string;
  tvlUsd: number;
  apy: number;
  stablecoin: boolean;
  ilRisk: string;
}

interface Props {
  pools: CatalogPool[];
  initialChain?: string;
}

const FEATURED_CHAINS = ['Ethereum', 'Solana', 'Arbitrum', 'Base', 'BSC', 'Polygon'];
const PAGE_SIZE = 24;

function formatUsd(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

export default function PoolCatalog({ pools, initialChain = 'All' }: Props) {
  const [query, setQuery] = useState('');
  const [activeChain, setActiveChain] = useState<string>(
    FEATURED_CHAINS.includes(initialChain) ? initialChain : 'All',
  );
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  // Keep typing responsive while filtering up to 400 pools.
  const deferredQuery = useDeferredValue(query);

  // Sync chain filter from runtime URL (static HTML cannot read query params at build time).
  useEffect(() => {
    const chain = new URLSearchParams(window.location.search).get('chain');
    if (chain && FEATURED_CHAINS.includes(chain)) {
      setActiveChain(chain);
    }
  }, []);

  // Reset pagination whenever the visible result set changes.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [deferredQuery, activeChain]);

  const chainOptions = useMemo(() => {
    return ['All', ...FEATURED_CHAINS];
  }, []);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const normalizedQuery = q.replace(/[-_]+/g, ' ');
    return pools.filter((pool) => {
      const matchesChain = activeChain === 'All' || pool.chain === activeChain;
      if (!matchesChain) return false;
      if (!q) return true;
      const haystack = `${pool.symbol} ${pool.project} ${pool.chain}`.toLowerCase().replace(/[-_]+/g, ' ');
      return haystack.includes(normalizedQuery);
    });
  }, [pools, deferredQuery, activeChain]);

  const visiblePools = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const remaining = filtered.length - visiblePools.length;
  const totalTvl = useMemo(() => filtered.reduce((sum, p) => sum + p.tvlUsd, 0), [filtered]);

  const handleChainChange = (chain: string) => {
    setActiveChain(chain);
    setVisibleCount(PAGE_SIZE);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (chain === 'All') {
        url.searchParams.delete('chain');
      } else {
        url.searchParams.set('chain', chain);
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  return (
    <div className="space-y-5">
      <div className="card p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <label htmlFor="pool-search" className="mb-2 block text-sm font-medium text-slate-200">
              Find a pool
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M21 21l-4.3-4.3m1.3-5.2a7 7 0 11-14 0 7 7 0 0114 0z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </span>
              <input
                id="pool-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Token, protocol, or network (e.g. ETH, Lido, Aave)..."
                className="input pl-11"
                autoComplete="off"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-slate-200">Network</p>
            <div className="flex flex-wrap gap-2">
              {chainOptions.map((chain) => (
                <button
                  key={chain}
                  type="button"
                  onClick={() => handleChainChange(chain)}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                    activeChain === chain
                      ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-300'
                      : 'border-slate-700 bg-slate-950/40 text-slate-300 hover:border-slate-600 hover:text-white'
                  }`}
                  aria-pressed={activeChain === chain}
                >
                  {chain}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-800/80 pt-4 text-sm text-slate-400">
          <span>
            Showing <span className="font-semibold text-slate-200">{visiblePools.length}</span> of{' '}
            <span className="font-semibold text-slate-200">{filtered.length}</span> pools
            {filtered.length !== pools.length && ` (${pools.length} total)`}
          </span>
          <span className="hidden text-slate-700 sm:inline">•</span>
          <span>
            Combined deposits: <span className="font-medium text-slate-200">{formatUsd(totalTvl)}</span>
          </span>
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setVisibleCount(PAGE_SIZE);
              }}
              className="ml-auto text-emerald-300 hover:text-emerald-200"
            >
              Clear search
            </button>
          )}
        </div>
      </div>

      {/* Results: render only a page of cards at a time to keep DOM and paint small */}
      {filtered.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="text-lg font-medium text-white">No pools found</p>
          <p className="mt-2 text-sm text-slate-400">Try a different token, protocol, or network filter.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visiblePools.map((pool) => (
              <a
                key={pool.slug}
                href={`/staking/${pool.slug}`}
                className="card card-hover group block p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-lg font-semibold text-white group-hover:text-emerald-50">
                        {pool.symbol}
                      </h3>
                      {pool.stablecoin && (
                        <span className="inline-flex rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-300">
                          Stable
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm text-slate-400">
                      {pool.project} · {pool.chain}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-right">
                    <p className="text-[11px] uppercase tracking-wide text-emerald-200/70">APY</p>
                    <p className="metric text-lg font-bold text-emerald-300">{pool.apy.toFixed(2)}%</p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-9 border-t border-slate-800/80 pt-4 text-sm">
                  <div>
                    <p className="text-slate-500">TVL</p>
                    <p className="metric font-medium text-slate-200">{formatUsd(pool.tvlUsd)}</p>
                  </div>
                  <div className="text-right" title="Impermanent loss risk — whether price changes between pooled assets can reduce your returns">
                    <p className="text-slate-500">Impermanent loss</p>
                    <p className="font-medium text-slate-200 text-left">
                      {pool.ilRisk === 'yes' ? 'Yes' : pool.ilRisk === 'no' ? 'No' : 'Not specified'}
                    </p>
                  </div>
                  <span className="ml-auto inline-flex items-center gap-1 text-emerald-300">
                    Calculate
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M5 12h14m-6-5 5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </div>
              </a>
            ))}
          </div>

          {remaining > 0 && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                className="btn-secondary"
              >
                Show more pools ({remaining} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
