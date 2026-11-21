// ==============================================================================
// Nittoo Dashboard Page
// Editorial Essentials Overview, Summary Metrics, Filter Tabs & Product Grid
// ==============================================================================

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Info, Package, Plus, Search, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { db } from '../lib/dataSource';
import { formatDisplayDate } from '../lib/dateUtils';
import { calculatePredictedLifespan } from '../lib/prediction';
import {
  isReminderDue,
  calculateExpectedFinishDate,
  recalculatePlanReminderDate,
} from '../lib/restock';
import { getPredictionMetrics } from '../hooks/usePrediction';
import { calculateEstimatedMonthlyConsumptionFromDetails } from '../lib/analytics';
import { ProductCard } from '../components/ProductCard';
import { FinishUsageModal, type FinishUsageSummary } from '../components/FinishUsageModal';
import { Toast } from '../components/Toast';
import { CountUpValue } from '../components/CountUpValue';
import { dataCache, areValuesEqual } from '../lib/dataCache';
import { getStaggerStyle } from '../lib/motion';
import type { ProductWithDetails } from '../types';

function getSortPriority(predictedRemaining: number | null): number {
  if (predictedRemaining === null) return 3;
  if (predictedRemaining < 0) return 1;
  return 2;
}

export function sortActiveProducts(
  products: ProductWithDetails[],
  referenceDate?: string
): ProductWithDetails[] {
  return [...products].sort((a, b) => {
    const metricsA = getPredictionMetrics(a, referenceDate);
    const metricsB = getPredictionMetrics(b, referenceDate);

    const prioA = getSortPriority(metricsA.predictedRemainingDays);
    const prioB = getSortPriority(metricsB.predictedRemainingDays);

    if (prioA !== prioB) {
      return prioA - prioB;
    }

    if (prioA === 1) {
      // Priority 1: Most overdue first (-10 before -2)
      return (metricsA.predictedRemainingDays ?? 0) - (metricsB.predictedRemainingDays ?? 0);
    }

    if (prioA === 2) {
      // Priority 2: Soonest future run-out first (2 before 55)
      return (metricsA.predictedRemainingDays ?? 0) - (metricsB.predictedRemainingDays ?? 0);
    }

    // Priority 3: No prediction. Sort by opened date, then name
    const dateA = a.active_usage?.opened_date || '';
    const dateB = b.active_usage?.opened_date || '';
    if (dateA !== dateB) {
      return dateB.localeCompare(dateA);
    }
    return a.name.localeCompare(b.name);
  });
}

export const DashboardPage: React.FC = () => {
  usePageMeta({ title: 'Dashboard', noindex: true });

  const { user } = useAuth();
  const location = useLocation();

  // Instant SWR state initialization from in-memory cache
  const cachedEntry = user?.id ? dataCache.get<ProductWithDetails[]>(user.id, 'dashboard') : null;

  const [products, setProducts] = useState<ProductWithDetails[]>(() => cachedEntry?.data ?? []);
  const [loading, setLoading] = useState<boolean>(() => !cachedEntry);
  const [error, setError] = useState<string | null>(null);

  // Stale-while-revalidate refs
  const isInitialLoad = useRef(!cachedEntry);
  const lastRefetchTimeRef = useRef(Date.now());
  const hasStaggeredRef = useRef(false);

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // Notice banner passed from navigation
  const [infoNotice, setInfoNotice] = useState<string | null>(
    (location.state as { infoNotice?: string })?.infoNotice || null
  );

  // Modal State for Finishing a Usage Period
  const [modalProduct, setModalProduct] = useState<ProductWithDetails | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [finishToast, setFinishToast] = useState<string | null>(null);

  const loadActiveProducts = useCallback(
    async (isSilent = false) => {
      if (!user?.id) return;
      const currentCached = dataCache.get<ProductWithDetails[]>(user.id, 'dashboard');
      const hasCachedData = !!currentCached;

      // Only show full skeleton indicator if there is NO cached data and it's not silent
      if (!hasCachedData && !isSilent) {
        setLoading(true);
      }

      try {
        const active = await db.getActiveProducts(user.id);
        dataCache.set(user.id, 'dashboard', active);
        setProducts((prev) => (areValuesEqual(prev, active) ? prev : active));
        setError(null);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to load active products';
        console.error('Failed to load active products:', err);
        // If initial load fails without cached data, display error banner.
        // If background refresh fails or cached data exists, keep existing products visible silently.
        if (!hasCachedData) {
          setError(msg);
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
    const entry = dataCache.get<ProductWithDetails[]>(user.id, 'dashboard');
    if (!entry) {
      // No cache: initial load with skeleton
      loadActiveProducts(false);
    } else if (dataCache.isStale(entry)) {
      // Stale cache: rendered immediately from cache, now silently revalidate
      loadActiveProducts(true);
    } else {
      // Fresh cache: rendered immediately, no initial refetch needed
    }
  }, [user?.id, loadActiveProducts]);

  // Silent background revalidation when returning to tab/window
  useEffect(() => {
    const handleFocusOrVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        const now = Date.now();
        // Throttle background revalidation (at most once every 3s)
        if (now - lastRefetchTimeRef.current >= 3000) {
          lastRefetchTimeRef.current = now;
          loadActiveProducts(true);
        }
      }
    };

    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);

    return () => {
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    };
  }, [loadActiveProducts]);

  // Urgency-sorted product list
  const sortedProducts = useMemo(() => {
    return sortActiveProducts(products);
  }, [products]);

  // Summary Metrics Computation
  const summaryMetrics = useMemo(() => {
    let runningSoonCount = 0;
    let overdueCount = 0;

    for (const p of products) {
      const metrics = getPredictionMetrics(p);
      if (metrics.isOverdue) {
        overdueCount++;
      } else if (
        metrics.predictedRemainingDays !== null &&
        metrics.predictedRemainingDays >= 0 &&
        metrics.predictedRemainingDays < 14
      ) {
        runningSoonCount++;
      }
    }

    const monthlyConsumptionTotal =
      calculateEstimatedMonthlyConsumptionFromDetails(products) ?? 0;

    return {
      activeCount: products.length,
      runningSoonCount,
      overdueCount,
      estimatedMonthlyCost: Math.round(monthlyConsumptionTotal),
    };
  }, [products]);

  // Category Tabs List
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['All', ...Array.from(set)];
  }, [products]);

  // Filtered Products based on search and category
  const filteredProducts = useMemo(() => {
    return sortedProducts.filter((p) => {
      const matchesCategory =
        selectedCategory === 'All' || p.category === selectedCategory;
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !query ||
        p.name.toLowerCase().includes(query) ||
        (p.brand && p.brand.toLowerCase().includes(query));
      return matchesCategory && matchesSearch;
    });
  }, [sortedProducts, selectedCategory, searchQuery]);

  // Due restock reminders (Stage 21; recompute relative plans against new predicted finish date)
  const dueRestockProducts = useMemo(() => {
    return products.filter((p) => {
      if (!p.restock_plan || p.restock_plan.status !== 'planned') return false;
      const avgLifespan = calculatePredictedLifespan({
        usagePeriods: p.finished_periods || [],
        product: p,
        purchases: p.purchases || [],
        activePurchase: p.active_purchase ?? p.latest_purchase,
      });
      const expectedFinish =
        p.active_usage && avgLifespan !== null && avgLifespan > 0
          ? calculateExpectedFinishDate(p.active_usage.opened_date, avgLifespan)
          : null;
      const effectivePlan = recalculatePlanReminderDate(p.restock_plan, expectedFinish);
      return isReminderDue(effectivePlan.reminder_date);
    });
  }, [products]);

  // Mark initial list entrance complete after first populated commit (StrictMode-safe)
  useEffect(() => {
    if (!loading && !error && products.length > 0 && !hasStaggeredRef.current) {
      hasStaggeredRef.current = true;
    }
  }, [loading, error, products.length]);

  const handleOpenFinishModal = (product: ProductWithDetails) => {
    setModalProduct(product);
    setIsModalOpen(true);
  };

  const handleCloseFinishModal = () => {
    setIsModalOpen(false);
    setModalProduct(null);
  };

  return (
    <div className="space-y-8">
      {/* Notice Banner */}
      {infoNotice && (
        <div className="p-4 rounded-xl bg-status-attention-bg border border-status-attention-border text-status-attention-text text-xs font-normal flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Info size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span className="leading-relaxed">{infoNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setInfoNotice(null)}
            className="text-status-attention-text hover:opacity-75 p-0.5 rounded-md cursor-pointer transition-opacity"
            aria-label="Dismiss notice"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Page Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <span className="text-xs font-medium text-brand-primary block mb-1">
            Personal dashboard
          </span>
          <h1 className="text-2xl sm:text-[30px] font-medium tracking-[-0.02em] text-text-primary leading-tight">
            Your Essentials
          </h1>
          <p className="text-[13px] sm:text-sm text-text-secondary mt-1.5 max-w-xl">
            See what's running low, what it costs, and what you've learned about your products.
          </p>
        </div>
        <div>
          <Link
            to="/add-product"
            className="btn-press inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-medium transition-colors cursor-pointer w-full sm:w-auto"
          >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>Add Product</span>
          </Link>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-6 bg-status-critical-bg border border-status-critical-border rounded-2xl text-center max-w-md mx-auto space-y-3">
          <p className="text-sm font-medium text-status-critical-text">Unable to load active essentials</p>
          <p className="text-xs text-status-critical-text">A connection issue occurred. Please try again.</p>
          <button
            type="button"
            onClick={() => loadActiveProducts()}
            className="btn-press h-10 px-4 rounded-lg bg-brand-primary text-white text-xs font-medium hover:bg-brand-primary-hover transition-colors cursor-pointer"
          >
            Retry Loading
          </button>
        </div>
      )}

      {/* Due Restock Reminders (Stage 21) - Quiet white card with amber left accent */}
      {!loading && !error && dueRestockProducts.length > 0 && (
        <div className="bg-surface-card border border-surface-border border-l-[3px] border-l-status-attention-fill rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-status-attention-fill" aria-hidden="true" />
              <span className="text-[13px] font-medium text-text-primary">
                Restock reminders
              </span>
            </div>
            <span className="text-xs font-mono font-medium tabular-nums text-status-attention-text bg-status-attention-bg border border-status-attention-border px-2 py-0.5 rounded-md">
              {dueRestockProducts.length} due
            </span>
          </div>

          <div className="divide-y divide-surface-border-subtle">
            {dueRestockProducts.map((p) => {
              const avgLifespan = calculatePredictedLifespan({
                usagePeriods: p.finished_periods || [],
                product: p,
                purchases: p.purchases || [],
                activePurchase: p.active_purchase ?? p.latest_purchase,
              });
              const expectedFinish =
                p.active_usage && avgLifespan !== null && avgLifespan > 0
                  ? calculateExpectedFinishDate(p.active_usage.opened_date, avgLifespan)
                  : null;

              return (
                <div
                  key={p.id}
                  className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <h4 className="text-sm font-medium text-text-primary truncate">{p.name}</h4>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {expectedFinish ? (
                        <>
                          <span>Estimated finish: {formatDisplayDate(expectedFinish)}</span>
                          <span className="text-surface-border mx-1.5" aria-hidden="true">·</span>
                        </>
                      ) : null}
                      <span className="text-status-attention-text font-medium">
                        Reminder due today
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      to={`/product/${p.id}`}
                      className="btn-press inline-flex items-center h-8 px-3 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors cursor-pointer"
                    >
                      View
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Refined Summary Editorial Data Cards */}
      {!loading && !error && products.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {/* Card 1: Active Essentials */}
          <div className="bg-surface-card border border-surface-border rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(26,29,26,0.04)] flex flex-col justify-between">
            <span className="text-xs font-normal text-text-muted block">
              Active essentials
            </span>
            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-[28px] font-mono font-medium tabular-nums text-text-primary leading-none">
                  <CountUpValue value={summaryMetrics.activeCount} />
                </span>
                <span className="text-xs text-text-secondary">
                  in daily use
                </span>
              </div>
              <Link
                to="/inventory"
                className="hidden sm:inline-flex items-center gap-1 text-xs text-brand-primary hover:underline font-medium"
              >
                <span>View inventory</span>
                <ArrowRight size={12} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Card 2: Running Low / Overdue */}
          <div className="bg-surface-card border border-surface-border rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(26,29,26,0.04)] flex flex-col justify-between">
            <span className="text-xs font-normal text-text-muted block">
              Attention needed
            </span>
            <div className="mt-3 flex flex-wrap items-baseline gap-2">
              <span className="text-2xl sm:text-[28px] font-mono font-medium tabular-nums text-text-primary leading-none">
                <CountUpValue value={summaryMetrics.overdueCount + summaryMetrics.runningSoonCount} />
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    summaryMetrics.overdueCount > 0
                      ? 'bg-status-critical-fill'
                      : summaryMetrics.runningSoonCount > 0
                      ? 'bg-status-attention-fill'
                      : 'bg-status-healthy-fill'
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={
                    summaryMetrics.overdueCount > 0
                      ? 'text-status-critical-text'
                      : summaryMetrics.runningSoonCount > 0
                      ? 'text-status-attention-text'
                      : 'text-text-secondary'
                  }
                >
                  {summaryMetrics.overdueCount > 0
                    ? `${summaryMetrics.overdueCount} overdue`
                    : summaryMetrics.runningSoonCount > 0
                    ? `${summaryMetrics.runningSoonCount} running out soon`
                    : 'all healthy'}
                </span>
              </span>
            </div>
          </div>

          {/* Card 3: Estimated Monthly Consumption */}
          <div className="col-span-2 sm:col-span-1 bg-surface-card border border-surface-border rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(26,29,26,0.04)] flex flex-col justify-between">
            <span className="text-xs font-normal text-text-muted block">
              Monthly consumption
            </span>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-[28px] font-mono font-medium tabular-nums text-text-primary leading-none">
                <CountUpValue value={summaryMetrics.estimatedMonthlyCost} prefix="৳" />
              </span>
              <span className="text-xs text-text-secondary">
                / month run rate
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Filter and Search Bar (shown when products exist) */}
      {!loading && !error && products.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`btn-press h-8 px-3 rounded-lg text-xs whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-brand-primary text-white font-medium'
                    : 'bg-surface-card border border-surface-border text-text-secondary hover:text-text-primary hover:bg-surface-subtle font-normal'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative min-w-[200px] sm:w-64">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search essentials..."
              className="w-full h-8 px-3 pl-8 pr-8 rounded-lg border border-surface-border text-xs text-text-primary bg-surface-card focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 placeholder:text-text-muted/70"
            />
            <Search
              size={14}
              strokeWidth={1.5}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              aria-hidden="true"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-0.5 cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} strokeWidth={1.5} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !error && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 skeleton-shimmer rounded-2xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-64 skeleton-shimmer rounded-2xl" />
            ))}
          </div>
        </div>
      )}

      {/* Empty State: Intentional, Calm Onboarding */}
      {!loading && !error && products.length === 0 && (
        <div className="bg-surface-card border border-surface-border rounded-2xl p-10 sm:p-14 text-center max-w-xl mx-auto space-y-5 shadow-[0_1px_2px_rgba(26,29,26,0.04)] my-8">
          <div className="w-12 h-12 rounded-xl bg-brand-primary-light text-brand-primary flex items-center justify-center mx-auto">
            <Package size={24} strokeWidth={1.5} aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-medium text-text-primary">
              No active essentials yet
            </h2>
            <p className="text-[13px] sm:text-sm text-text-secondary max-w-md mx-auto leading-relaxed">
              Start tracking a product to learn how long it really lasts, what it costs to use each day, and when you will need to rebuy.
            </p>
          </div>
          <div className="pt-1">
            <Link
              to="/add-product"
              className="btn-press inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>Add First Essential</span>
            </Link>
          </div>
        </div>
      )}

      {/* No Search Results */}
      {!loading && !error && products.length > 0 && filteredProducts.length === 0 && (
        <div className="bg-surface-card border border-surface-border rounded-2xl p-12 text-center max-w-md mx-auto space-y-3">
          <p className="text-sm font-medium text-text-primary">No matching essentials found</p>
          <p className="text-xs text-text-secondary">
            No products match "{searchQuery}" in category "{selectedCategory}".
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('All');
            }}
            className="btn-press text-xs font-medium text-brand-primary hover:underline pt-1 cursor-pointer"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Active Essentials Product Grid */}
      {!loading && !error && filteredProducts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProducts.map((product, index) => (
            <div
              key={product.id}
              className={!hasStaggeredRef.current ? 'animate-stagger-in h-full' : 'h-full'}
              style={!hasStaggeredRef.current ? getStaggerStyle(index) : undefined}
            >
              <ProductCard
                product={product}
                onMarkFinished={handleOpenFinishModal}
              />
            </div>
          ))}
        </div>
      )}

      {/* Finish Usage Modal Dialog */}
      <FinishUsageModal
        product={modalProduct}
        isOpen={isModalOpen}
        onClose={handleCloseFinishModal}
        onFinished={(summary: FinishUsageSummary) => {
          setFinishToast(`${summary.productName} is finished. ${summary.daysUsed}-day cycle recorded.`);
          loadActiveProducts();
        }}
      />

      <Toast message={finishToast} onDismiss={() => setFinishToast(null)} />
    </div>
  );
};
