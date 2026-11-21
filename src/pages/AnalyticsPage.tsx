// ==============================================================================
// Nittoo Consumption Analytics Page
// Cross-product consumption insights, run rates, and upcoming depletion alerts
// ==============================================================================

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, BarChart3, Check, Plus } from 'lucide-react';
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { CountUpValue } from '../components/CountUpValue';
import { db } from '../lib/dataSource';
import { formatDisplayDate } from '../lib/dateUtils';
import {
  getUpcomingPurchases,
  calculateEstimatedMonthlyConsumption,
  getCostEfficiencyRankings,
  getCostComparisonChartData,
  getCategorySpending,
  type UpcomingPurchaseItem,
  type ProductCostEfficiency,
  type CostComparisonChartPoint,
  type CategorySpending,
} from '../lib/analytics';
import { calculateConfidence, getConfidenceBadgeStyles } from '../lib/confidence';
import { dataCache, areValuesEqual } from '../lib/dataCache';
import type { ProductWithHistory } from '../types';

export const AnalyticsPage: React.FC = () => {
  usePageMeta({ title: 'Consumption Analytics', noindex: true });

  const { user } = useAuth();

  // Instant SWR state initialization from in-memory cache
  const cachedEntry = user?.id ? dataCache.get<ProductWithHistory[]>(user.id, 'analytics') : null;

  const initialComputed = cachedEntry?.data
    ? cachedEntry.data.length === 0
      ? {
          hasProducts: false,
          upcomingPurchases: [] as UpcomingPurchaseItem[],
          monthlyConsumption: null as number | null,
          costRankings: { mostEfficient: [], leastEfficient: [] },
          chartData: [] as CostComparisonChartPoint[],
          categorySpending: [] as CategorySpending[],
        }
      : {
          hasProducts: true,
          upcomingPurchases: getUpcomingPurchases(cachedEntry.data),
          monthlyConsumption: calculateEstimatedMonthlyConsumption(cachedEntry.data),
          costRankings: getCostEfficiencyRankings(cachedEntry.data),
          chartData: getCostComparisonChartData(cachedEntry.data),
          categorySpending: getCategorySpending(cachedEntry.data),
        }
    : null;

  const [loading, setLoading] = useState<boolean>(() => !cachedEntry);
  const [error, setError] = useState<string | null>(null);

  // Stale-while-revalidate refs
  const isInitialLoad = useRef(!cachedEntry);
  const lastRefetchTimeRef = useRef(Date.now());

  const [upcomingPurchases, setUpcomingPurchases] = useState<UpcomingPurchaseItem[]>(
    () => initialComputed?.upcomingPurchases ?? []
  );
  const [monthlyConsumption, setMonthlyConsumption] = useState<number | null>(
    () => initialComputed?.monthlyConsumption ?? null
  );
  const [costRankings, setCostRankings] = useState<{
    mostEfficient: ProductCostEfficiency[];
    leastEfficient: ProductCostEfficiency[];
  }>(() => initialComputed?.costRankings ?? { mostEfficient: [], leastEfficient: [] });
  const [chartData, setChartData] = useState<CostComparisonChartPoint[]>(
    () => initialComputed?.chartData ?? []
  );
  const [categorySpending, setCategorySpending] = useState<CategorySpending[]>(
    () => initialComputed?.categorySpending ?? []
  );
  const [hasProducts, setHasProducts] = useState<boolean>(
    () => initialComputed?.hasProducts ?? true
  );

  const loadAnalyticsData = useCallback(
    async (isSilent = false) => {
      if (!user?.id) return;
      const currentCached = dataCache.get<ProductWithHistory[]>(user.id, 'analytics');
      const hasCachedData = !!currentCached;

      if (!hasCachedData && !isSilent) {
        setLoading(true);
      }

      try {
        const validHistories = await db.getUserProductsWithHistory(user.id);
        dataCache.set(user.id, 'analytics', validHistories);

        if (validHistories.length === 0) {
          setHasProducts(false);
          setUpcomingPurchases([]);
          setMonthlyConsumption(null);
          setCostRankings({ mostEfficient: [], leastEfficient: [] });
          setChartData([]);
          setCategorySpending([]);
          setError(null);
          return;
        }

        setHasProducts(true);

        // Compute pure analytics metrics
        const upcoming = getUpcomingPurchases(validHistories);
        const monthly = calculateEstimatedMonthlyConsumption(validHistories);
        const rankings = getCostEfficiencyRankings(validHistories);
        const chartPoints = getCostComparisonChartData(validHistories);
        const catSpending = getCategorySpending(validHistories);

        setUpcomingPurchases((prev) => (areValuesEqual(prev, upcoming) ? prev : upcoming));
        setMonthlyConsumption((prev) => (prev === monthly ? prev : monthly));
        setCostRankings((prev) => (areValuesEqual(prev, rankings) ? prev : rankings));
        setChartData((prev) => (areValuesEqual(prev, chartPoints) ? prev : chartPoints));
        setCategorySpending((prev) => (areValuesEqual(prev, catSpending) ? prev : catSpending));
        setError(null);
      } catch (err: unknown) {
        console.error('Failed to load analytics data:', err);
        if (!hasCachedData) {
          setError('Unable to load analytics data. Please try again later.');
        }
      } finally {
        isInitialLoad.current = false;
        setLoading(false);
      }
    },
    [user?.id]
  );

  // Initial load / SWR revalidation
  useEffect(() => {
    if (!user?.id) return;
    const entry = dataCache.get<ProductWithHistory[]>(user.id, 'analytics');
    if (!entry) {
      loadAnalyticsData(false);
    } else if (dataCache.isStale(entry)) {
      loadAnalyticsData(true);
    }
  }, [user?.id, loadAnalyticsData]);

  // Silent background revalidation on window focus / tab return
  useEffect(() => {
    const handleFocusOrVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastRefetchTimeRef.current >= 3000) {
          lastRefetchTimeRef.current = now;
          loadAnalyticsData(true);
        }
      }
    };

    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);

    return () => {
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    };
  }, [loadAnalyticsData]);

  // Loading Skeleton State
  if (loading) {
    return (
      <div className="space-y-8">
        <div className="space-y-2">
          <div className="h-8 skeleton-shimmer rounded-lg w-64" />
          <div className="h-4 skeleton-shimmer rounded-md w-96 max-w-full" />
        </div>
        <div className="h-48 skeleton-shimmer border border-surface-border rounded-2xl p-6" />
        <div className="h-32 skeleton-shimmer border border-surface-border rounded-2xl p-6" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="skeleton-shimmer border border-surface-border rounded-2xl p-6 h-48" />
          <div className="skeleton-shimmer border border-surface-border rounded-2xl p-6 h-48" />
        </div>
        <div className="skeleton-shimmer border border-surface-border rounded-2xl p-6 h-64" />
      </div>
    );
  }

  // Error State
  if (error) {
    return (
      <div className="max-w-md mx-auto text-center py-16 space-y-4">
        <div className="w-12 h-12 rounded-xl bg-status-critical-bg text-status-critical-text flex items-center justify-center mx-auto">
          <AlertCircle size={20} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <h2 className="text-xl font-medium text-text-primary">Error Loading Analytics</h2>
        <p className="text-xs text-text-secondary">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="btn-press h-10 px-5 text-xs font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors cursor-pointer"
        >
          Try Again
        </button>
      </div>
    );
  }

  // Empty Account State
  if (!hasProducts) {
    return (
      <div className="max-w-xl mx-auto text-center py-12 sm:py-16 bg-surface-card border border-surface-border rounded-2xl p-8 sm:p-12 shadow-[0_1px_2px_rgba(26,29,26,0.04)] my-8 space-y-5">
        <div className="w-12 h-12 rounded-xl bg-brand-primary-light text-brand-primary flex items-center justify-center mx-auto">
          <BarChart3 size={24} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-medium text-text-primary">
            Nothing to analyze yet
          </h2>
          <p className="text-[13px] sm:text-sm text-text-secondary leading-relaxed max-w-md mx-auto">
            Complete your first product usage cycles and Nittoo will start computing your true daily costs, restock forecasts, and consumption patterns.
          </p>
        </div>
        <div className="pt-1">
          <Link
            to="/add-product"
            className="btn-press inline-flex items-center justify-center gap-2 h-10 px-5 text-sm font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors cursor-pointer"
          >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>Add Your First Essential</span>
          </Link>
        </div>
      </div>
    );
  }

  const eligibleCount = costRankings.mostEfficient.length;
  const maxCostPerDay = chartData.reduce((max, pt) => Math.max(max, pt.costPerDay), 0);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <span className="text-xs font-medium text-brand-primary block mb-1">
          Consumption intelligence
        </span>
        <h1 className="text-2xl sm:text-[30px] font-medium tracking-[-0.02em] text-text-primary leading-tight">
          Analytics & Forecasting
        </h1>
        <p className="text-[13px] sm:text-sm text-text-secondary mt-1.5">
          Daily cost-of-ownership, baseline monthly run rate, and smart re-order timelines.
        </p>
      </div>

      {/* Priority 1: UPCOMING PURCHASES */}
      <div className="bg-surface-card border border-surface-border rounded-2xl p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-medium text-text-primary">Upcoming Depletions (Next 30 Days)</h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Products predicted to run out soon based on completed historical lifespans.
            </p>
          </div>
          {upcomingPurchases.length > 0 ? (
            <span className="self-start sm:self-auto text-xs font-mono font-medium tabular-nums px-2.5 py-1 bg-status-attention-bg text-status-attention-text rounded-md border border-status-attention-border">
              {upcomingPurchases.length} Needs Attention
            </span>
          ) : (
            <span className="self-start sm:self-auto text-xs font-medium px-2.5 py-1 bg-status-healthy-bg text-status-healthy-text rounded-md border border-status-healthy-border">
              Supply Healthy
            </span>
          )}
        </div>

        {upcomingPurchases.length > 0 ? (
          <div className="border border-surface-border-subtle rounded-xl divide-y divide-surface-border-subtle overflow-hidden">
            {upcomingPurchases.map((item) => (
              <div
                key={item.product.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-surface-bg/60 transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      to={`/product/${item.product.id}`}
                      className="font-medium text-text-primary hover:text-brand-primary text-sm transition-colors"
                    >
                      {item.product.brand && !item.product.name.toLowerCase().startsWith(item.product.brand.toLowerCase())
                        ? `${item.product.brand} `
                        : ''}
                      {item.product.name}
                    </Link>
                    <span className="text-xs text-text-muted">
                      · {item.product.category}
                    </span>
                    {item.isOverdue ? (
                      <span className="text-xs font-mono font-medium tabular-nums px-2 py-0.5 rounded-md bg-status-critical-bg text-status-critical-text border border-status-critical-border inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-status-critical-fill" aria-hidden="true" />
                        <span>Overdue by {Math.abs(item.predictedRemainingDays)} day{Math.abs(item.predictedRemainingDays) === 1 ? '' : 's'}</span>
                      </span>
                    ) : (
                      <span className="text-xs font-mono font-medium tabular-nums px-2 py-0.5 rounded-md bg-status-attention-bg text-status-attention-text border border-status-attention-border inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-status-attention-fill" aria-hidden="true" />
                        <span>{item.predictedRemainingDays} day{item.predictedRemainingDays === 1 ? '' : 's'} left</span>
                      </span>
                    )}
                  </div>
                  <div className="text-text-secondary text-xs flex items-center gap-1.5 flex-wrap">
                    <span>
                      {item.isOverdue ? (
                        <>Predicted finish was <strong className="font-mono font-medium tabular-nums text-text-primary">{formatDisplayDate(item.predictedFinishDate)}</strong></>
                      ) : (
                        <>Predicted finish: <strong className="font-mono font-medium tabular-nums text-text-primary">{formatDisplayDate(item.predictedFinishDate)}</strong></>
                      )}
                    </span>
                    {(() => {
                      const conf = calculateConfidence(item.completedCycles);
                      const badgeStyles = getConfidenceBadgeStyles(conf.state);
                      return (
                        <>
                          <span className="text-surface-border" aria-hidden="true">·</span>
                          <span
                            className={`text-[11px] px-1.5 py-0.5 rounded-md font-medium ${badgeStyles.badgeClass}`}
                            title={conf.semanticMeaning}
                          >
                            {conf.label}
                          </span>
                          <span className="text-text-muted text-[11px]">
                            ({conf.supportingText})
                          </span>
                        </>
                      );
                    })()}
                  </div>
                </div>

                <div className="text-left sm:text-right shrink-0 pt-1 sm:pt-0">
                  <span className="text-xs font-normal text-text-muted block">Estimated next rebuy</span>
                  <div className="font-mono font-medium text-text-primary text-base tabular-nums">
                    ৳{Math.round(item.estimatedNextPrice).toLocaleString()}
                  </div>
                  <span className="text-[11px] text-text-muted block">(from purchase history)</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 bg-surface-bg border border-dashed border-surface-border rounded-xl">
            <p className="text-xs text-text-primary font-medium">
              No products are expected to run out within the next 30 days.
            </p>
            <p className="text-xs text-text-muted mt-1 max-w-sm mx-auto">
              All active essentials have sufficient supply or are building their baseline lifespan.
            </p>
          </div>
        )}
      </div>

      {/* Priority 2: PRIMARY METRIC: ESTIMATED MONTHLY CONSUMPTION COST */}
      <div className="bg-surface-card border border-surface-border border-l-[3px] border-l-brand-primary rounded-2xl p-6 sm:p-7 shadow-[0_1px_2px_rgba(26,29,26,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-brand-primary block">
            Baseline run rate
          </span>
          <h2 className="text-xl font-medium text-text-primary">
            Estimated Monthly Consumption
          </h2>
          <p className="text-[13px] text-text-secondary max-w-xl leading-relaxed">
            Standardizes your essential consumption into a steady 30-day run rate based on completed bottle lifespans. Reflects ongoing daily usage rather than lump-sum shopping totals.
          </p>
          {monthlyConsumption !== null && (
            <p className="text-xs text-brand-primary font-medium pt-1 inline-flex items-center gap-1.5">
              <Check size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Calculated across {eligibleCount} product{eligibleCount === 1 ? '' : 's'} with completed lifespans.</span>
            </p>
          )}
        </div>

        <div className="text-left sm:text-right shrink-0">
          {monthlyConsumption !== null ? (
            <>
              <div className="text-3xl sm:text-4xl font-mono font-medium tabular-nums text-brand-primary tracking-[-0.02em]">
                <CountUpValue value={Math.round(monthlyConsumption)} prefix="৳" />
              </div>
              <span className="text-xs text-text-muted font-normal">/ month normalized</span>
            </>
          ) : (
            <>
              <div className="text-lg font-medium text-text-secondary">Not enough data</div>
              <span className="text-xs text-text-muted">Complete a cycle to calculate</span>
            </>
          )}
        </div>
      </div>

      {/* Stage 18: CATEGORY SPENDING INTELLIGENCE */}
      <div className="bg-surface-card border border-surface-border rounded-2xl p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-xs font-medium text-brand-primary block mb-0.5">
              Category spending
            </span>
            <h2 className="text-base sm:text-lg font-medium text-text-primary">
              Estimated Consumption by Category
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Estimated 30-day consumption run rate broken down across essential categories.
            </p>
          </div>
          {categorySpending.length > 0 && (
            <span className="self-start sm:self-auto text-xs font-mono tabular-nums text-text-muted">
              {categorySpending.length} Categor{categorySpending.length === 1 ? 'y' : 'ies'}
            </span>
          )}
        </div>

        {categorySpending.length > 0 ? (
          <div className="space-y-6">
            {/* Visual Horizontal Distribution (Recharts) — one accent on leading category, warm stone on rest */}
            <div className="w-full pt-1">
              <ResponsiveContainer width="100%" height={Math.max(160, categorySpending.length * 36)}>
                <BarChart
                  layout="vertical"
                  data={categorySpending}
                  margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#EFECE6" />
                  <XAxis
                    type="number"
                    unit="%"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#646964', fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={{ stroke: '#E5E3DC' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={140}
                    tick={{ fontSize: 12, fill: '#525752', fontWeight: 500 }}
                    axisLine={{ stroke: '#E5E3DC' }}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F8F7F4' }}
                    formatter={(value, _name, item) => {
                      const payload = item?.payload as CategorySpending | undefined;
                      return [
                        `${value ?? 0}% · ৳${payload?.monthlyCost.toLocaleString() ?? 0}/mo (${payload?.productCount ?? 0} item${payload?.productCount === 1 ? '' : 's'})`,
                        'Share of Monthly Run Rate',
                      ];
                    }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderRadius: '10px',
                      border: '1px solid #E5E3DC',
                      boxShadow: '0 4px 12px rgba(26, 29, 26, 0.06)',
                      fontSize: '12px',
                      color: '#1A1D1A',
                    }}
                  />
                  <Bar
                    dataKey="percentageOfTotal"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={20}
                    isAnimationActive={false}
                  >
                    {categorySpending.map((entry, idx) => (
                      <Cell
                        key={entry.category}
                        fill={idx === 0 ? '#2D6A4F' : '#CFCBC2'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Ranked Category Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {categorySpending.map((item, idx) => (
                <div
                  key={item.category}
                  className="p-3.5 bg-surface-bg rounded-xl border border-surface-border-subtle flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-text-primary truncate">
                      {item.category}
                    </span>
                    <span
                      className={`text-xs font-mono font-medium tabular-nums shrink-0 ${
                        idx === 0 ? 'text-brand-primary' : 'text-text-muted'
                      }`}
                    >
                      {item.percentageOfTotal}%
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between pt-2 border-t border-surface-border-subtle text-xs">
                    <span className="font-mono font-medium tabular-nums text-text-primary text-sm">
                      ৳{item.monthlyCost.toLocaleString()}
                      <span className="text-[11px] font-sans text-text-muted font-normal ml-0.5">/ mo</span>
                    </span>
                    <span className="text-text-muted text-[11px] font-mono tabular-nums">
                      {item.productCount} product{item.productCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-center py-8 bg-surface-bg border border-dashed border-surface-border rounded-xl">
            <p className="text-xs text-text-primary font-medium">
              Not enough completed history for category insights.
            </p>
            <p className="text-xs text-text-muted mt-1 max-w-sm mx-auto">
              Complete usage cycles on your essentials to reveal how your monthly consumption divides across categories.
            </p>
          </div>
        )}
      </div>

      {/* Priority 3: COST EFFICIENCY RANKINGS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Most Cost-Efficient */}
        <div className="bg-surface-card border border-surface-border rounded-2xl p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-brand-primary" aria-hidden="true" />
              <h3 className="text-sm font-medium text-text-primary">
                Most Cost-Efficient Essentials
              </h3>
            </div>
            <p className="text-xs text-text-secondary">Lowest daily cost of ownership</p>
          </div>

          {costRankings.mostEfficient.length > 0 ? (
            <div className="divide-y divide-surface-border-subtle">
              {costRankings.mostEfficient.map((item) => (
                <div
                  key={item.product.id}
                  className="flex items-center justify-between text-xs py-2.5 first:pt-0 last:pb-0 gap-3"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/product/${item.product.id}`}
                      className="font-medium text-text-primary hover:text-brand-primary transition-colors block truncate"
                    >
                      {item.product.brand && !item.product.name.toLowerCase().startsWith(item.product.brand.toLowerCase())
                        ? `${item.product.brand} `
                        : ''}
                      {item.product.name}
                    </Link>
                    <span className="text-[11px] font-mono tabular-nums text-text-muted">
                      Expected: ~{Math.round(item.averageLifespan)}d · ~৳{Math.round(item.monthlyCost)}/mo
                    </span>
                  </div>
                  <span className="font-mono font-medium tabular-nums text-brand-primary shrink-0 text-sm">
                    ৳{item.costPerDay.toFixed(2)}/day
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 bg-surface-bg border border-dashed border-surface-border rounded-xl">
              <p className="text-xs text-text-muted">
                Complete usage cycles to view cost efficiency rankings.
              </p>
            </div>
          )}
        </div>

        {/* Least Cost-Efficient */}
        <div className="bg-surface-card border border-surface-border rounded-2xl p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-status-attention-fill" aria-hidden="true" />
              <h3 className="text-sm font-medium text-text-primary">
                Highest Daily Cost Essentials
              </h3>
            </div>
            <p className="text-xs text-text-secondary">Highest daily cost of ownership</p>
          </div>

          {costRankings.leastEfficient.length > 0 ? (
            <div className="divide-y divide-surface-border-subtle">
              {costRankings.leastEfficient.map((item) => (
                <div
                  key={item.product.id}
                  className="flex items-center justify-between text-xs py-2.5 first:pt-0 last:pb-0 gap-3"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/product/${item.product.id}`}
                      className="font-medium text-text-primary hover:text-brand-primary transition-colors block truncate"
                    >
                      {item.product.brand && !item.product.name.toLowerCase().startsWith(item.product.brand.toLowerCase())
                        ? `${item.product.brand} `
                        : ''}
                      {item.product.name}
                    </Link>
                    <span className="text-[11px] font-mono tabular-nums text-text-muted">
                      Expected: ~{Math.round(item.averageLifespan)}d · ~৳{Math.round(item.monthlyCost)}/mo
                    </span>
                  </div>
                  <span className="font-mono font-medium tabular-nums text-status-attention-text shrink-0 text-sm">
                    ৳{item.costPerDay.toFixed(2)}/day
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 bg-surface-bg border border-dashed border-surface-border rounded-xl">
              <p className="text-xs text-text-muted">
                Complete usage cycles to view cost efficiency rankings.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Priority 4: COST PER DAY COMPARISON CHART (Horizontal layout prevents X-axis label collision) */}
      <div className="bg-surface-card border border-surface-border rounded-2xl p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-4">
        <div>
          <h3 className="text-base font-medium text-text-primary">Cost Per Day Comparison</h3>
          <p className="text-xs text-text-secondary mt-0.5">
            Normalized cost per day across essentials with completed lifespans (৳/day).
          </p>
        </div>

        {chartData.length > 0 ? (
          <div className="w-full pt-1">
            <ResponsiveContainer width="100%" height={Math.max(240, chartData.length * 34)}>
              <BarChart
                layout="vertical"
                data={chartData}
                margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#EFECE6" />
                <XAxis
                  type="number"
                  domain={[0, 'auto']}
                  tick={{ fontSize: 11, fill: '#646964', fontFamily: 'JetBrains Mono, monospace' }}
                  tickLine={false}
                  axisLine={{ stroke: '#E5E3DC' }}
                  tickFormatter={(val) => `৳${val}`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={180}
                  tick={{ fontSize: 11, fill: '#525752' }}
                  tickLine={false}
                  axisLine={{ stroke: '#E5E3DC' }}
                  tickFormatter={(label: string) =>
                    label.length > 26 ? `${label.slice(0, 25)}…` : label
                  }
                />
                <Tooltip
                  cursor={{ fill: '#F8F7F4' }}
                  formatter={(value) => [`৳${Number(value || 0).toFixed(2)} / day`, 'Cost Per Day']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #E5E3DC',
                    boxShadow: '0 4px 12px rgba(26, 29, 26, 0.06)',
                    fontSize: '12px',
                    color: '#1A1D1A',
                  }}
                />
                <Bar
                  dataKey="costPerDay"
                  radius={[0, 4, 4, 0]}
                  maxBarSize={20}
                  isAnimationActive={false}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.costPerDay === maxCostPerDay ? '#2D6A4F' : '#CFCBC2'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-48 w-full bg-surface-bg border border-dashed border-surface-border rounded-xl flex items-center justify-center text-xs text-text-muted text-center px-4">
            Complete a usage cycle on your products to view the cost comparison chart.
          </div>
        )}
      </div>
    </div>
  );
};
