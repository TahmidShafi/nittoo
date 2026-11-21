// ==============================================================================
// Nittoo Product Comparison & Value Intelligence Page (/compare)
// Personal value & consumption comparison between two tracked essentials
// Strictly separates observed completed-cycle data from active estimates
// ==============================================================================

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { db } from '../lib/dataSource';
import { buildComparisonReport, type ComparisonReport } from '../lib/comparison';
import { getConfidenceBadgeStyles } from '../lib/confidence';
import { dataCache, areValuesEqual } from '../lib/dataCache';
import type { Product, ProductWithHistory } from '../types';

export const ProductComparisonPage: React.FC = () => {
  usePageMeta({ title: 'Product Comparison', noindex: true });

  const { user } = useAuth();
  const userId = user?.id;
  const [searchParams, setSearchParams] = useSearchParams();

  const baseId = searchParams.get('base') || '';
  const targetId = searchParams.get('target') || '';

  // Instant SWR state initialization from in-memory cache
  const cachedProds = userId ? dataCache.get<Product[]>(userId, 'all-products') : null;
  const cachedA = userId && baseId ? dataCache.get<ProductWithHistory>(userId, `product:${baseId}`) : null;
  const cachedB = userId && targetId ? dataCache.get<ProductWithHistory>(userId, `product:${targetId}`) : null;
  const hasBothCached = (!baseId || !!cachedA) && (!targetId || !!cachedB);

  // Data State
  const [allProducts, setAllProducts] = useState<Product[]>(() => cachedProds?.data ?? []);
  const [historyA, setHistoryA] = useState<ProductWithHistory | null>(() => cachedA?.data ?? null);
  const [historyB, setHistoryB] = useState<ProductWithHistory | null>(() => cachedB?.data ?? null);
  const [loading, setLoading] = useState<boolean>(() => !hasBothCached && !!(baseId || targetId));
  const [error, setError] = useState<string | null>(null);

  // Stale-while-revalidate refs
  const isInitialLoad = useRef(!hasBothCached);
  const lastRefetchTimeRef = useRef(Date.now());

  // Search filter for comparison product selector
  const [searchQuery, setSearchQuery] = useState('');

  // 1. Load User Tracked Products with SWR (re-hydrates or clears on account switch)
  useEffect(() => {
    if (!userId) {
      setAllProducts([]);
      setHistoryA(null);
      setHistoryB(null);
      return;
    }
    let mounted = true;
    const activeUserId = userId;

    async function loadProducts() {
      try {
        const prods = await db.getAllUserProducts(activeUserId);
        dataCache.set(activeUserId, 'all-products', prods);
        if (mounted) setAllProducts((prev) => (areValuesEqual(prev, prods) ? prev : prods));
      } catch (err) {
        console.error('Failed to load user products:', err);
      }
    }

    const entry = dataCache.get<Product[]>(activeUserId, 'all-products');
    setAllProducts(entry?.data ?? []);
    if (!entry || dataCache.isStale(entry)) {
      loadProducts();
    }

    return () => {
      mounted = false;
    };
  }, [userId]);

  // 2. Load Histories for Base and Target Products (Batched & Stale-while-revalidate)
  const loadHistories = useCallback(
    async (isSilent = false) => {
      if (!user?.id) return;
      const currentA = baseId ? dataCache.get<ProductWithHistory>(user.id, `product:${baseId}`) : null;
      const currentB = targetId ? dataCache.get<ProductWithHistory>(user.id, `product:${targetId}`) : null;
      const hasCached = (!baseId || !!currentA) && (!targetId || !!currentB);

      if (!hasCached && !isSilent) {
        setLoading(true);
      }

      try {
        const promises: [
          Promise<ProductWithHistory | null>,
          Promise<ProductWithHistory | null>
        ] = [
          baseId ? db.getProductHistory(baseId, user.id) : Promise.resolve(null),
          targetId ? db.getProductHistory(targetId, user.id) : Promise.resolve(null),
        ];

        const [resA, resB] = await Promise.all(promises);
        if (baseId && resA) dataCache.set(user.id, `product:${baseId}`, resA);
        if (targetId && resB) dataCache.set(user.id, `product:${targetId}`, resB);
        if (baseId && targetId && resA && resB) {
          const compKey = dataCache.getComparisonKey(baseId, targetId);
          dataCache.set(user.id, compKey, { base: resA, target: resB });
        }

        setHistoryA((prev) => (areValuesEqual(prev, resA) ? prev : resA));
        setHistoryB((prev) => (areValuesEqual(prev, resB) ? prev : resB));
        setError(null);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to load comparison data';
        console.error('Failed to load comparison data:', err);
        if (!hasCached) {
          setError(msg);
        }
      } finally {
        isInitialLoad.current = false;
        setLoading(false);
      }
    },
    [user?.id, baseId, targetId]
  );

  // Sync parameter selection with SWR cache
  useEffect(() => {
    if (!user?.id) return;
    const entryA = baseId ? dataCache.get<ProductWithHistory>(user.id, `product:${baseId}`) : null;
    const entryB = targetId ? dataCache.get<ProductWithHistory>(user.id, `product:${targetId}`) : null;
    const hasA = !baseId || !!entryA;
    const hasB = !targetId || !!entryB;

    if (hasA && hasB) {
      setHistoryA(entryA?.data ?? null);
      setHistoryB(entryB?.data ?? null);
      setLoading(false);
      isInitialLoad.current = false;
      const isAnyStale = (entryA && dataCache.isStale(entryA)) || (entryB && dataCache.isStale(entryB));
      if (isAnyStale) {
        loadHistories(true);
      }
    } else {
      if (!entryA) setHistoryA(null);
      if (!entryB) setHistoryB(null);
      setLoading(true);
      isInitialLoad.current = true;
      loadHistories(false);
    }
  }, [user?.id, baseId, targetId, loadHistories]);

  // Silent background revalidation on window focus / tab return
  useEffect(() => {
    const handleFocusOrVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastRefetchTimeRef.current >= 3000) {
          lastRefetchTimeRef.current = now;
          loadHistories(true);
        }
      }
    };

    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);

    return () => {
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    };
  }, [loadHistories]);

  // Build comparison report
  const report: ComparisonReport | null = useMemo(() => {
    if (!historyA || !historyB) return null;
    return buildComparisonReport(historyA, historyB);
  }, [historyA, historyB]);

  // Filter products for target selection
  const selectableProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allProducts.filter((p) => {
      if (baseId && p.id === baseId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [allProducts, baseId, searchQuery]);

  const handleSelectBase = (product: Product) => {
    const newParams = new URLSearchParams(searchParams);
    newParams.set('base', product.id);
    setSearchParams(newParams);
  };

  const handleSelectTarget = (product: Product) => {
    const newParams = new URLSearchParams(searchParams);
    newParams.set('target', product.id);
    setSearchParams(newParams);
  };

  const handleClearTarget = () => {
    const newParams = new URLSearchParams(searchParams);
    newParams.delete('target');
    setSearchParams(newParams);
  };

  return (
    <div className="space-y-8">
      {/* Breadcrumb Navigation */}
      <div>
        <Link
          to={baseId ? `/product/${baseId}` : '/dashboard'}
          className="btn-press inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors py-1"
        >
          <ArrowLeft size={14} strokeWidth={1.5} aria-hidden="true" />
          <span>{baseId ? 'Back to Product Detail' : 'Back to Dashboard'}</span>
        </Link>
      </div>

      {/* Page Header */}
      <div className="border-b border-surface-border pb-6">
        <span className="text-xs font-medium text-brand-primary mb-1 block">
          Value intelligence
        </span>
        <h1 className="text-2xl sm:text-[30px] font-medium tracking-[-0.02em] text-text-primary leading-tight">
          Product Comparison
        </h1>
        <p className="text-[13px] sm:text-sm text-text-secondary mt-1.5">
          Compare personal value, unit economics, and observed consumption history between your tracked essentials.
        </p>
      </div>

      {/* Error Feedback */}
      {error && (
        <div className="p-4 rounded-xl bg-status-critical-bg border border-status-critical-border text-xs sm:text-sm text-status-critical-text flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-status-critical-fill shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-press h-8 text-xs font-medium px-3 bg-surface-card border border-status-critical-border rounded-lg hover:bg-status-critical-bg cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-4 py-2">
          <div className="h-28 skeleton-shimmer rounded-2xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="h-20 skeleton-shimmer rounded-xl" />
            <div className="h-20 skeleton-shimmer rounded-xl" />
          </div>
        </div>
      ) : !baseId ? (
        /* STATE 0: SELECT BASE PRODUCT */
        <div className="bg-surface-card border border-surface-border rounded-2xl p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-4">
          <div>
            <h2 className="text-base font-medium text-text-primary">
              Select Base Product to Compare
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Choose an essential from your portfolio as the reference product.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {allProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectBase(p)}
                className="btn-press text-left p-4 rounded-xl border border-surface-border hover:border-brand-primary hover:bg-status-healthy-bg/40 transition-colors flex items-center justify-between gap-3 group cursor-pointer"
              >
                <div>
                  <span className="text-sm font-medium text-text-primary group-hover:text-brand-primary transition-colors">
                    {p.name}
                  </span>
                  <span className="text-xs text-text-secondary block mt-0.5">
                    {[p.brand, p.category, p.size_value ? `${p.size_value} ${p.size_unit}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <span className="text-xs font-medium text-brand-primary opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 shrink-0">
                  <span>Select</span>
                  <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : !targetId || !historyB ? (
        /* STATE 1: BASE SELECTED, CHOOSE COMPARISON TARGET */
        <div className="space-y-6">
          {/* Base Product Card */}
          {historyA && (
            <div className="bg-surface-card border border-surface-border rounded-2xl p-5 shadow-[0_1px_2px_rgba(26,29,26,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs font-normal text-text-muted block mb-1">
                  Reference essential
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-medium text-text-primary">
                    {historyA.product.name}
                  </h2>
                  {historyA.product.brand && (
                    <span className="text-xs text-text-secondary">
                      ({historyA.product.brand})
                    </span>
                  )}
                  <span className="text-xs text-text-muted">
                    · {historyA.product.category}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const newParams = new URLSearchParams(searchParams);
                  newParams.delete('base');
                  setSearchParams(newParams);
                }}
                className="btn-press text-xs font-medium text-brand-primary hover:underline self-start sm:self-auto cursor-pointer"
              >
                Change Reference Product
              </button>
            </div>
          )}

          {/* Target Selection Picker */}
          <div className="bg-surface-card border border-surface-border rounded-2xl p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-4">
            <div className="border-b border-surface-border-subtle pb-3">
              <span className="text-xs font-medium text-brand-primary block">
                Compare product
              </span>
              <h3 className="text-base font-medium text-text-primary mt-0.5">
                Choose a product from your history to compare with {historyA?.product.name}
              </h3>
            </div>

            {/* Search Input */}
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your tracked essentials by name, brand, or category..."
              className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card placeholder:text-text-muted/70"
            />

            {/* Selectable Results */}
            <div className="divide-y divide-surface-border-subtle border border-surface-border-subtle rounded-xl max-h-80 overflow-y-auto">
              {selectableProducts.length === 0 ? (
                <div className="p-6 text-center text-xs text-text-muted">
                  No other essentials match your query.
                </div>
              ) : (
                selectableProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="p-4 hover:bg-surface-bg/70 transition-colors flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-text-primary">
                          {prod.name}
                        </span>
                        {prod.brand && (
                          <span className="text-xs text-text-secondary">
                            {prod.brand}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-text-muted mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>{prod.category}</span>
                        {prod.size_value && (
                          <>
                            <span className="text-surface-border" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{prod.size_value} {prod.size_unit}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectTarget(prod)}
                      className="btn-press inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
                    >
                      <span>Compare</span>
                      <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : report ? (
        /* STATE 2: BOTH PRODUCTS LOADED -> COMPARISON VIEW */
        <div className="space-y-6">
          {/* Header Product Pair Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Product A Card */}
            <div className="bg-surface-card border border-surface-border rounded-2xl p-5 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-normal text-text-muted">
                  Reference essential
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-surface-subtle text-text-secondary border border-surface-border">
                  {report.productA.confidenceLabel}
                </span>
              </div>
              <h2 className="text-lg font-medium text-text-primary">
                {report.productA.product.name}
              </h2>
              <div className="flex items-center gap-2 text-xs text-text-secondary flex-wrap">
                {report.productA.product.brand && (
                  <span className="font-medium text-text-primary">
                    {report.productA.product.brand}
                  </span>
                )}
                <span className="text-text-muted">
                  · {report.productA.product.category}
                </span>
                {report.productA.sizeValue && (
                  <span className="font-mono tabular-nums text-text-muted">
                    · {report.productA.sizeValue} {report.productA.sizeUnit}
                  </span>
                )}
              </div>
            </div>

            {/* Product B Card */}
            <div className="bg-surface-card border border-surface-border rounded-2xl p-5 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-brand-primary">
                  Comparison essential
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-status-healthy-bg text-status-healthy-text border border-status-healthy-border">
                    {report.productB.confidenceLabel}
                  </span>
                  <button
                    type="button"
                    onClick={handleClearTarget}
                    className="text-xs font-medium text-text-muted hover:text-text-primary hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              </div>
              <h2 className="text-lg font-medium text-text-primary">
                {report.productB.product.name}
              </h2>
              <div className="flex items-center gap-2 text-xs text-text-secondary flex-wrap">
                {report.productB.product.brand && (
                  <span className="font-medium text-text-primary">
                    {report.productB.product.brand}
                  </span>
                )}
                <span className="text-text-muted">
                  · {report.productB.product.category}
                </span>
                {report.productB.sizeValue && (
                  <span className="font-mono tabular-nums text-text-muted">
                    · {report.productB.sizeValue} {report.productB.sizeUnit}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Cross-Category Advisory Notice */}
          {!report.isSameCategory && (
            <div className="p-4 rounded-xl bg-status-attention-bg border border-status-attention-border text-xs text-status-attention-text flex items-start gap-2.5 animate-page-in">
              <AlertTriangle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-relaxed">
                These products are from different categories ({report.productA.product.category} vs {report.productB.product.category}). Compare value metrics carefully.
              </span>
            </div>
          )}

          {/* NITTOO VALUE INSIGHT CALLOUT */}
          <div className="bg-surface-card border border-surface-border border-l-[3px] border-l-brand-primary rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand-primary" aria-hidden="true" />
                <span className="text-xs font-medium text-brand-primary">
                  Nittoo value insight
                </span>
              </div>
              {report.isEarlyData && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-status-attention-bg text-status-attention-text border border-status-attention-border">
                  Early / Limited Data
                </span>
              )}
            </div>
            <p className="text-base sm:text-lg font-medium text-text-primary">
              "{report.insightSummary}"
            </p>
            {report.confidenceNotice && (
              <p className="text-xs text-text-muted">
                {report.confidenceNotice}
              </p>
            )}
          </div>

          {/* COMPARISON METRICS GRID */}
          <div className="bg-surface-card border border-surface-border rounded-2xl divide-y divide-surface-border-subtle shadow-[0_1px_2px_rgba(26,29,26,0.04)] overflow-hidden">
            {/* 1. PURCHASE PRICE */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="w-full sm:w-1/3">
                <span className="text-xs font-medium text-text-primary block mb-0.5">
                  Purchase price
                </span>
                <span className="text-xs text-text-muted">Latest acquisition cost</span>
              </div>

              <div className="w-full sm:w-2/3 grid grid-cols-3 items-center gap-2">
                <div>
                  <span className="text-sm sm:text-base font-mono font-medium tabular-nums text-text-primary">
                    ৳{report.productA.latestPurchasePrice?.toLocaleString() ?? '—'}
                  </span>
                  <span className="text-[11px] text-text-muted block">Reference</span>
                </div>

                <div className="text-center">
                  {report.priceComparison && (
                    <span
                      className={`text-xs font-mono font-medium tabular-nums px-2 py-0.5 rounded-md border inline-block ${
                        report.priceComparison.absolute === 0
                          ? 'bg-surface-subtle text-text-secondary border-surface-border'
                          : report.priceComparison.absolute < 0
                          ? 'bg-status-healthy-bg text-status-healthy-text border-status-healthy-border'
                          : 'bg-status-attention-bg text-status-attention-text border-status-attention-border'
                      }`}
                    >
                      {report.priceComparison.formattedDiff}
                    </span>
                  )}
                </div>

                <div className="text-right">
                  <span className="text-sm sm:text-base font-mono font-medium tabular-nums text-text-primary">
                    ৳{report.productB.latestPurchasePrice?.toLocaleString() ?? '—'}
                  </span>
                  <span className="text-[11px] text-text-muted block">Comparison</span>
                </div>
              </div>
            </div>

            {/* 2. VOLUME / SIZE */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="w-full sm:w-1/3">
                <span className="text-xs font-medium text-text-primary block mb-0.5">
                  Package size
                </span>
                <span className="text-xs text-text-muted">Container net quantity</span>
              </div>

              <div className="w-full sm:w-2/3 grid grid-cols-3 items-center gap-2">
                <div>
                  <span className="text-sm sm:text-base font-mono font-medium tabular-nums text-text-primary">
                    {report.productA.sizeValue ? `${report.productA.sizeValue} ${report.productA.sizeUnit}` : '—'}
                  </span>
                  <span className="text-[11px] text-text-muted block">Reference</span>
                </div>

                <div className="text-center">
                  <span className="text-xs font-mono font-medium tabular-nums text-text-secondary bg-surface-subtle px-2 py-0.5 rounded-md border border-surface-border inline-block">
                    {report.sizeComparison.formattedDiff}
                  </span>
                </div>

                <div className="text-right">
                  <span className="text-sm sm:text-base font-mono font-medium tabular-nums text-text-primary">
                    {report.productB.sizeValue ? `${report.productB.sizeValue} ${report.productB.sizeUnit}` : '—'}
                  </span>
                  <span className="text-[11px] text-text-muted block">Comparison</span>
                </div>
              </div>
            </div>

            {/* 3. PRICE PER UNIT */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="w-full sm:w-1/3">
                <span className="text-xs font-medium text-text-primary block mb-0.5">
                  Price per unit
                </span>
                <span className="text-xs text-text-muted">Bulk buying density</span>
              </div>

              <div className="w-full sm:w-2/3 grid grid-cols-3 items-center gap-2">
                <div>
                  <span className="text-sm sm:text-base font-mono font-medium tabular-nums text-text-primary">
                    {report.productA.unitPriceLabel ?? '—'}
                  </span>
                  <span className="text-[11px] text-text-muted block">Reference</span>
                </div>

                <div className="text-center">
                  {report.unitPriceComparison ? (
                    <span className="text-xs font-mono font-medium tabular-nums text-text-secondary bg-surface-subtle px-2 py-0.5 rounded-md border border-surface-border inline-block">
                      {report.unitPriceComparison.formattedDiff}
                    </span>
                  ) : (
                    <span className="text-xs text-text-muted">Unavailable</span>
                  )}
                </div>

                <div className="text-right">
                  <span className="text-sm sm:text-base font-mono font-medium tabular-nums text-text-primary">
                    {report.productB.unitPriceLabel ?? '—'}
                  </span>
                  <span className="text-[11px] text-text-muted block">Comparison</span>
                </div>
              </div>
            </div>

            {/* 4. OBSERVED LIFESPAN */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="w-full sm:w-1/3">
                <span className="text-xs font-medium text-text-primary block mb-0.5">
                  Observed lifespan
                </span>
                <span className="text-xs text-text-muted">Actual days lasted in completed cycles</span>
              </div>

              <div className="w-full sm:w-2/3 grid grid-cols-3 items-center gap-2">
                <div>
                  {report.productA.observedAverageLifespan !== null ? (
                    <div>
                      <span className="text-sm sm:text-base font-mono font-medium tabular-nums text-text-primary block">
                        {report.productA.observedAverageLifespan} days
                      </span>
                      <span
                        className={`text-[11px] px-1.5 py-0.5 rounded-md font-medium inline-block mt-1 ${getConfidenceBadgeStyles(report.productA.confidenceState).badgeClass}`}
                        title={report.productA.confidenceSupporting}
                      >
                        {report.productA.confidenceLabel}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-text-muted">Learning</span>
                  )}
                  <span className="text-[11px] text-text-muted block mt-0.5">Reference</span>
                </div>

                <div className="text-center">
                  {report.lifespanComparison ? (
                    <span className="text-xs font-mono font-medium tabular-nums text-status-healthy-text bg-status-healthy-bg px-2 py-0.5 rounded-md border border-status-healthy-border inline-block">
                      {report.lifespanComparison.formattedDiff}
                    </span>
                  ) : (
                    <span className="text-xs text-text-muted">Requires completed cycles</span>
                  )}
                </div>

                <div className="text-right">
                  {report.productB.observedAverageLifespan !== null ? (
                    <div>
                      <span className="text-sm sm:text-base font-mono font-medium tabular-nums text-text-primary block">
                        {report.productB.observedAverageLifespan} days
                      </span>
                      <span
                        className={`text-[11px] px-1.5 py-0.5 rounded-md font-medium inline-block mt-1 ${getConfidenceBadgeStyles(report.productB.confidenceState).badgeClass}`}
                        title={report.productB.confidenceSupporting}
                      >
                        {report.productB.confidenceLabel}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-text-muted">Learning</span>
                  )}
                  <span className="text-[11px] text-text-muted block mt-0.5">Comparison</span>
                </div>
              </div>
            </div>

            {/* 5. YOUR OBSERVED COST / DAY */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-bg/60">
              <div className="w-full sm:w-1/3">
                <span className="text-xs font-medium text-brand-primary block mb-0.5">
                  Your cost / day
                </span>
                <span className="text-xs text-text-secondary">True value for your actual usage</span>
              </div>

              <div className="w-full sm:w-2/3 grid grid-cols-3 items-center gap-2">
                <div>
                  {report.productA.observedCostPerDay !== null ? (
                    <span className="text-base sm:text-lg font-mono font-medium tabular-nums text-text-primary">
                      ৳{report.productA.observedCostPerDay.toFixed(2)}/day
                    </span>
                  ) : (
                    <span className="text-xs text-text-muted">Learning</span>
                  )}
                  <span className="text-[11px] text-text-muted block">Reference</span>
                </div>

                <div className="text-center">
                  {report.costPerDayComparison ? (
                    <span
                      className={`text-xs font-mono font-medium tabular-nums px-2 py-0.5 rounded-md border inline-block ${
                        report.costPerDayComparison.absolute < 0
                          ? 'bg-status-healthy-bg text-status-healthy-text border-status-healthy-border'
                          : report.costPerDayComparison.absolute > 0
                          ? 'bg-status-attention-bg text-status-attention-text border-status-attention-border'
                          : 'bg-surface-subtle text-text-secondary border-surface-border'
                      }`}
                    >
                      {report.costPerDayComparison.formattedDiff}
                    </span>
                  ) : (
                    <span className="text-xs text-text-muted">Requires completed cycles</span>
                  )}
                </div>

                <div className="text-right">
                  {report.productB.observedCostPerDay !== null ? (
                    <span className="text-base sm:text-lg font-mono font-medium tabular-nums text-text-primary">
                      ৳{report.productB.observedCostPerDay.toFixed(2)}/day
                    </span>
                  ) : (
                    <span className="text-xs text-text-muted">Learning</span>
                  )}
                  <span className="text-[11px] text-text-muted block">Comparison</span>
                </div>
              </div>
            </div>

            {/* 6. NORMALIZED MONTHLY CONSUMPTION */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="w-full sm:w-1/3">
                <span className="text-xs font-medium text-text-primary block mb-0.5">
                  Est. monthly consumption
                </span>
                <span className="text-xs text-text-muted">Standardized 30-day run rate</span>
              </div>

              <div className="w-full sm:w-2/3 grid grid-cols-3 items-center gap-2">
                <div>
                  {report.productA.observedMonthlyConsumption !== null ? (
                    <span className="text-sm sm:text-base font-mono font-medium tabular-nums text-text-primary">
                      ~৳{report.productA.observedMonthlyConsumption.toLocaleString()}/mo
                    </span>
                  ) : (
                    <span className="text-xs text-text-muted">Learning</span>
                  )}
                  <span className="text-[11px] text-text-muted block">Reference</span>
                </div>

                <div className="text-center">
                  {report.monthlyConsumptionComparison ? (
                    <span className="text-xs font-mono font-medium tabular-nums text-text-secondary bg-surface-subtle px-2 py-0.5 rounded-md border border-surface-border inline-block">
                      {report.monthlyConsumptionComparison.formattedDiff}
                    </span>
                  ) : (
                    <span className="text-xs text-text-muted">Requires completed cycles</span>
                  )}
                </div>

                <div className="text-right">
                  {report.productB.observedMonthlyConsumption !== null ? (
                    <span className="text-sm sm:text-base font-mono font-medium tabular-nums text-text-primary">
                      ~৳{report.productB.observedMonthlyConsumption.toLocaleString()}/mo
                    </span>
                  ) : (
                    <span className="text-xs text-text-muted">Learning</span>
                  )}
                  <span className="text-[11px] text-text-muted block">Comparison</span>
                </div>
              </div>
            </div>
          </div>

          {/* CURRENT / PREDICTED CONTEXT (Strictly separated from observed metrics) */}
          <div className="bg-surface-subtle/60 border border-surface-border rounded-2xl p-5 space-y-4">
            <div className="border-b border-surface-border pb-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-medium text-text-primary">
                  Current active bottle context (non-historical)
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-surface-card border border-surface-border text-text-secondary">
                  Context Only — Never Substituted Into Historical Metrics
                </span>
              </div>
              <p className="text-xs text-text-secondary mt-1">
                Active container progress and predictions reflect in-flight status. Historical comparisons above are strictly grounded in completed cycles.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Product A Active Context */}
              <div className="bg-surface-card border border-surface-border rounded-xl p-4 space-y-2">
                <span className="text-xs font-medium text-text-primary block">
                  {report.productA.product.name}
                </span>
                {report.productA.activeUsageContext ? (
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-text-secondary">
                      <span>Status:</span>
                      <span className="font-medium text-brand-primary">Active container</span>
                    </div>
                    <div className="flex justify-between text-text-secondary">
                      <span>Opened on:</span>
                      <span className="font-mono tabular-nums font-medium text-text-primary">
                        {report.productA.activeUsageContext.openedDate}
                      </span>
                    </div>
                    <div className="flex justify-between text-text-secondary">
                      <span>Elapsed usage:</span>
                      <span className="font-mono tabular-nums font-medium text-text-primary">
                        {report.productA.activeUsageContext.elapsedDays} days
                      </span>
                    </div>
                    <div className="flex justify-between text-text-secondary">
                      <span>Predicted remaining:</span>
                      <span className="font-mono tabular-nums font-medium text-text-primary">
                        {report.productA.activeUsageContext.predictedRemainingDays !== null
                          ? `~${report.productA.activeUsageContext.predictedRemainingDays} days`
                          : 'Learning (Requires completed cycle)'}
                      </span>
                    </div>
                    {report.productA.activeUsageContext.predictedFinishDate && (
                      <div className="flex justify-between text-text-secondary">
                        <span>Predicted finish:</span>
                        <span className="font-mono tabular-nums font-medium text-text-primary">
                          {report.productA.activeUsageContext.predictedFinishDate}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-text-muted py-2">
                    No active bottle currently in use.
                  </div>
                )}
              </div>

              {/* Product B Active Context */}
              <div className="bg-surface-card border border-surface-border rounded-xl p-4 space-y-2">
                <span className="text-xs font-medium text-brand-primary block">
                  {report.productB.product.name}
                </span>
                {report.productB.activeUsageContext ? (
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-text-secondary">
                      <span>Status:</span>
                      <span className="font-medium text-brand-primary">Active container</span>
                    </div>
                    <div className="flex justify-between text-text-secondary">
                      <span>Opened on:</span>
                      <span className="font-mono tabular-nums font-medium text-text-primary">
                        {report.productB.activeUsageContext.openedDate}
                      </span>
                    </div>
                    <div className="flex justify-between text-text-secondary">
                      <span>Elapsed usage:</span>
                      <span className="font-mono tabular-nums font-medium text-text-primary">
                        {report.productB.activeUsageContext.elapsedDays} days
                      </span>
                    </div>
                    <div className="flex justify-between text-text-secondary">
                      <span>Predicted remaining:</span>
                      <span className="font-mono tabular-nums font-medium text-text-primary">
                        {report.productB.activeUsageContext.predictedRemainingDays !== null
                          ? `~${report.productB.activeUsageContext.predictedRemainingDays} days`
                          : 'Learning (Requires completed cycle)'}
                      </span>
                    </div>
                    {report.productB.activeUsageContext.predictedFinishDate && (
                      <div className="flex justify-between text-text-secondary">
                        <span>Predicted finish:</span>
                        <span className="font-mono tabular-nums font-medium text-text-primary">
                          {report.productB.activeUsageContext.predictedFinishDate}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-text-muted py-2">
                    No active bottle currently in use.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
