import { useMemo, useState } from 'react';

type CompoundMode = 'daily' | 'monthly' | 'none';

export interface StakingCalculatorProps {
  apy: number;
  symbol: string;
  project: string;
  chain: string;
  tvlUsd: number;
  slug: string;
  poolUrl: string;
}

interface ChartPoint {
  month: number;
  value: number;
  profit: number;
}

const AMOUNT_PRESETS = [100, 1000, 5000, 10000];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value >= 1000 ? 0 : 2,
  }).format(value);
}

function formatAxisValue(value: number, range: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    const decimals = range / 1_000_000 < 0.1 ? 2 : range / 1_000_000 < 10 ? 1 : 0;
    return `${sign}$${m.toFixed(decimals)}M`;
  }
  if (abs >= 10_000) {
    const k = abs / 1_000;
    const decimals = range / 1_000 < 0.1 ? 2 : range / 1_000 < 10 ? 1 : 0;
    return `${sign}$${k.toFixed(decimals)}k`;
  }
  if (abs >= 1_000) {
    if (range < 0.1) return `${sign}$${abs.toFixed(3)}`;
    if (range < 1) return `${sign}$${abs.toFixed(2)}`;
    if (range < 10) return `${sign}$${abs.toFixed(2)}`;
    if (range < 100) return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
    return `${sign}$${abs.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }
  if (abs >= 1) {
    if (range < 0.1) return `${sign}$${abs.toFixed(3)}`;
    if (range < 1) return `${sign}$${abs.toFixed(2)}`;
    if (range < 10) return `${sign}$${abs.toFixed(2)}`;
    return `${sign}$${abs.toFixed(0)}`;
  }
  if (range < 0.01) return `${sign}$${abs.toFixed(4)}`;
  return `${sign}$${abs.toFixed(2)}`;
}

function formatCurrencyPrecise(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function calculateFinalAmount(
  principal: number,
  apyPercent: number,
  months: number,
  mode: CompoundMode,
): number {
  const rate = apyPercent / 100;
  const years = months / 12;

  if (principal <= 0 || months <= 0 || rate <= 0) return principal;

  switch (mode) {
    case 'daily': {
      const days = years * 365;
      return principal * Math.pow(1 + rate / 365, days);
    }
    case 'monthly': {
      return principal * Math.pow(1 + rate / 12, months);
    }
    case 'none': {
      return principal * (1 + rate * years);
    }
    default:
      return principal;
  }
}

function buildSeries(principal: number, apyPercent: number, months: number, mode: CompoundMode): ChartPoint[] {
  const points: ChartPoint[] = [];
  for (let month = 0; month <= months; month++) {
    const value = calculateFinalAmount(principal, apyPercent, month, mode);
    points.push({
      month,
      value,
      profit: value - principal,
    });
  }
  return points;
}

function GrowthChart({ points, principal }: { points: ChartPoint[]; principal: number }) {
  const width = 560;
  const height = 290;
  const padding = { top: 20, right: 16, bottom: 42, left: 82 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;

  const values = points.map((p) => p.value);
  const minY = Math.min(principal, ...values);
  const maxY = Math.max(...values);
  const yRange = Math.max(maxY - minY, 1);
  const xMax = Math.max(points[points.length - 1]?.month ?? 1, 1);

  const xFor = (month: number) => padding.left + (month / xMax) * innerW;
  const yFor = (value: number) => padding.top + innerH - ((value - minY) / yRange) * innerH;

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.month).toFixed(2)} ${yFor(p.value).toFixed(2)}`)
    .join(' ');

  const areaPath = `${linePath} L ${xFor(xMax).toFixed(2)} ${yFor(minY).toFixed(2)} L ${xFor(0).toFixed(2)} ${yFor(minY).toFixed(2)} Z`;

  const yTicks = 4;
  const tickValues = Array.from({ length: yTicks + 1 }, (_, i) => minY + (yRange * i) / yTicks);

  const xTickCount = Math.min(xMax, 5);
  const xTicks = Array.from({ length: xTickCount + 1 }, (_, i) => Math.round((xMax * i) / xTickCount));

  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950/50 p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-200">Growth projection</p>
        <p className="text-xs text-slate-400">Your deposit vs. projected balance</p>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="Chart showing projected balance growth by month"
      >
        <defs>
          <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Y grid + labels */}
        {tickValues.map((tick, i) => {
          const y = yFor(tick);
          return (
            <g key={`y-${i}`}>
              <line
                x1={padding.left}
                y1={y}
                x2={width - padding.right}
                y2={y}
                stroke="#1e293b"
                strokeDasharray="4 4"
              />
              <text
                x={padding.left - 10}
                y={y + 4}
                textAnchor="end"
                fontSize="14"
                fill="#e2e8f0"
              >
                {formatAxisValue(tick, yRange)}
              </text>
            </g>
          );
        })}

        {/* X labels */}
        {xTicks.map((month) => (
          <g key={`x-${month}`}>
            <line
              x1={xFor(month)}
              y1={padding.top}
              x2={xFor(month)}
              y2={height - padding.bottom}
              stroke="#0f172a"
            />
            <text
              x={xFor(month)}
              y={height - 10}
              textAnchor="middle"
              fontSize="14"
              fill="#e2e8f0"
            >
              {month}m
            </text>
          </g>
        ))}

        {/* Principal baseline */}
        <line
          x1={padding.left}
          y1={yFor(principal)}
          x2={width - padding.right}
          y2={yFor(principal)}
          stroke="#64748b"
          strokeDasharray="5 4"
        />

        {/* Area + line */}
        <path d={areaPath} fill="url(#growthFill)" />
        <path d={linePath} fill="none" stroke="#34d399" strokeWidth="3" strokeLinecap="round" />

        {/* End point */}
        {points.length > 0 && (
          <g>
            <circle
              cx={xFor(points[points.length - 1].month)}
              cy={yFor(points[points.length - 1].value)}
              r="4.5"
              fill="#34d399"
            />
            <circle
              cx={xFor(points[points.length - 1].month)}
              cy={yFor(points[points.length - 1].value)}
              r="8"
              fill="#34d399"
              fillOpacity="0.15"
            />
          </g>
        )}
      </svg>
    </div>
  );
}

export default function StakingCalculator({ apy, symbol, project, chain, tvlUsd, slug, poolUrl }: StakingCalculatorProps) {
  const [amount, setAmount] = useState<number>(1000);
  const [amountInput, setAmountInput] = useState<string>('1000');
  const [months, setMonths] = useState<number>(12);
  const [mode, setMode] = useState<CompoundMode>('daily');

  const safeAmount = Number.isFinite(amount) && amount >= 0 ? amount : 0;
  const safeMonths = clamp(Math.round(months || 1), 1, 36);

  const result = useMemo(() => {
    const finalAmount = calculateFinalAmount(safeAmount, apy, safeMonths, mode);
    const profit = finalAmount - safeAmount;
    const roi = safeAmount > 0 ? (profit / safeAmount) * 100 : 0;
    const series = buildSeries(safeAmount, apy, safeMonths, mode);
    return { finalAmount, profit, roi, series };
  }, [safeAmount, apy, safeMonths, mode]);

  const handleAmountChange = (raw: string) => {
    setAmountInput(raw);
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const parsed = Number.parseFloat(cleaned);
    if (Number.isFinite(parsed)) {
      setAmount(parsed);
    } else if (cleaned === '' || cleaned === '.') {
      setAmount(0);
    }
  };

  const applyPreset = (value: number) => {
    setAmount(value);
    setAmountInput(String(value));
  };

  const modeLabel: Record<CompoundMode, string> = {
    daily: 'Daily',
    monthly: 'Monthly',
    none: 'None',
  };

  return (
    <div className="card">
      <div className="border-b border-slate-800/80 p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium text-emerald-300">Staking yield calculator</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-white">
              Estimate your {symbol} rewards
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Based on <span className="font-medium text-slate-200">{apy.toFixed(2)}% APY</span> on {project} ({chain}).
              Rates are variable and can change.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="badge badge-emerald">{apy.toFixed(2)}% APY</span>
            <span className="badge">TVL {formatCurrency(tvlUsd)}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.05fr_0.95fr]">
        {/* Controls */}
        <div className="space-y-5">
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor="amount" className="text-sm font-medium text-slate-200">
                Investment amount (USD)
              </label>
              <span className="text-xs text-slate-400">Default: $1,000</span>
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">$</span>
              <input
                id="amount"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => handleAmountChange(e.target.value)}
                className="input pl-8"
                placeholder="1000"
                aria-label="Investment amount in USD"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {AMOUNT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                    safeAmount === preset
                      ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-300'
                      : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  ${preset.toLocaleString('en-US')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor="term" className="text-sm font-medium text-slate-200">
                Staking period
              </label>
              <span className="rounded-md bg-slate-800 px-2 py-1 text-sm font-semibold text-emerald-300">
                {safeMonths} {safeMonths === 1 ? 'month' : 'months'}
              </span>
            </div>
            <input
              id="term"
              type="range"
              min={1}
              max={36}
              step={1}
              value={safeMonths}
              onChange={(e) => setMonths(Number.parseInt(e.target.value, 10))}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-emerald-400"
              aria-label="Staking period in months"
            />
            <div className="mt-2 flex justify-between text-xs text-slate-500">
              <span>1 mo</span>
              <span>12 mo</span>
              <span>24 mo</span>
              <span>36 mo</span>
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-slate-200">Reinvestment (compounding)</p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { value: 'daily', label: 'Daily' },
                { value: 'monthly', label: 'Monthly' },
                { value: 'none', label: 'None' },
              ] as const).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setMode(option.value)}
                  className={`rounded-xl border px-3 py-3 text-sm font-medium transition-colors ${
                    mode === option.value
                      ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-300'
                      : 'border-slate-700 bg-slate-950/40 text-slate-300 hover:border-slate-600 hover:text-white'
                  }`}
                  aria-pressed={mode === option.value}
                >
                  <span className="block">Compound</span>
                  <span className="block text-xs opacity-80">{option.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {mode === 'none'
                ? 'Simple interest: rewards are not reinvested.'
                : mode === 'monthly'
                  ? 'Rewards are reinvested once per month.'
                  : 'Rewards are reinvested every day (365 times per year).'}
            </p>
          </div>

          {/* Results */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">Estimated profit</p>
              <p className="metric mt-2 text-2xl font-semibold text-emerald-300">{formatCurrencyPrecise(result.profit)}</p>
              <p className="metric mt-1 text-xs text-slate-500">ROI {result.roi.toFixed(2)}%</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">Total value</p>
              <p className="metric mt-2 text-2xl font-semibold text-white">{formatCurrencyPrecise(result.finalAmount)}</p>
              <p className="mt-1 text-xs text-slate-500">After {safeMonths} months</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">Compounding</p>
              <p className="mt-2 text-2xl font-semibold text-white">{modeLabel[mode]}</p>
              <p className="mt-1 text-xs text-slate-500">{apy.toFixed(2)}% APY</p>
            </div>
          </div>

          <a
            href={poolUrl}
            target="_blank"
            rel="nofollow noopener"
            className="btn-primary w-full text-center text-base"
            data-cta="stake"
            data-pool={slug}
          >
            View {symbol} pool on {project} ({apy.toFixed(2)}% APY) →
          </a>
          <p className="text-center text-xs text-slate-500">
            Opens the pool page on DeFiLlama. Check the official protocol site and risks before depositing funds.
          </p>
        </div>

        {/* Chart + breakdown */}
        <div className="space-y-4">
          <GrowthChart points={result.series} principal={safeAmount} />

          <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-slate-200">Monthly breakdown</p>
              <p className="text-xs text-slate-500">Showing key milestones</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[280px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Month</th>
                    <th className="py-2 pr-3 font-medium">Balance</th>
                    <th className="py-2 font-medium">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {result.series
                    .filter((p) => {
                      if (p.month === 0 || p.month === safeMonths) return true;
                      if (safeMonths <= 12) return p.month % 3 === 0;
                      if (safeMonths <= 24) return p.month % 6 === 0;
                      return p.month % 12 === 0;
                    })
                    .map((point) => (
                      <tr key={point.month} className="border-b border-slate-800/60 last:border-0">
                        <td className="metric py-2 pr-3 text-slate-300">{point.month}</td>
                        <td className="metric py-2 pr-3 text-slate-100">{formatCurrencyPrecise(point.value)}</td>
                        <td className="metric py-2 font-medium text-emerald-300">{formatCurrencyPrecise(point.profit)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
