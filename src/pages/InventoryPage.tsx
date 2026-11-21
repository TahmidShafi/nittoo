// ==============================================================================
// Nittoo Inventory Management Page (/inventory)
// Surfaces Active (currently in-use) vs Unopened (backup purchases) inventory
// Follows Linear-inspired personal consumption architecture
// ==============================================================================

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Archive, ArrowRight, Plus, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { db } from '../lib/dataSource';
import { getTodayLocal, formatDisplayDate } from '../lib/dateUtils';
import { isReminderDue } from '../lib/restock';
import { getPredictionMetrics } from '../hooks/usePrediction';
import { EditInventoryModal } from '../components/EditInventoryModal';
import { dataCache, areValuesEqual } from '../lib/dataCache';
import { getStaggerStyle } from '../lib/motion';
import type {
  Product,
  Purchase,
  ProductWithDetails,
  UnopenedInventoryItem,
  UserInventory,
} from '../types';

export const InventoryPage: React.FC = () => {
  usePageMeta({ title: 'Inventory', noindex: true });

  const { user } = useAuth();

  // Instant SWR state initialization from in-memory cache
  const cachedEntry = user?.id ? dataCache.get<UserInventory>(user.id, 'inventory') : null;

  const [inventory, setInventory] = useState<UserInventory>(() => cachedEntry?.data ?? { active: [], unopened: [] });
  const [loading, setLoading] = useState<boolean>(() => !cachedEntry);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [activatingId, setActivatingId] = useState<string | null>(null);

  // Stale-while-revalidate refs
  const isInitialLoad = useRef(!cachedEntry);
  const lastRefetchTimeRef = useRef(Date.now());
  const hasStaggeredRef = useRef(false);

  useEffect(() => {
    if (
      !loading &&
      !error &&
      (inventory.active.length > 0 || inventory.unopened.length > 0) &&
      !hasStaggeredRef.current
    ) {
      hasStaggeredRef.current = true;
    }
  }, [loading, error, inventory.active.length, inventory.unopened.length]);

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [editPurchase, setEditPurchase] = useState<Purchase | null>(null);
  const [editMode, setEditMode] = useState<'active_bottle' | 'unopened'>('unopened');

  const loadInventory = useCallback(
    async (isSilent = false) => {
      if (!user?.id) return;
      const currentCached = dataCache.get<UserInventory>(user.id, 'inventory');
      const hasCachedData = !!currentCached;

      if (!hasCachedData && !isSilent) {
        setLoading(true);
      }
      try {
        const data = await db.getUserInventory(user.id);
        dataCache.set(user.id, 'inventory', data);
        setInventory((prev) => (areValuesEqual(prev, data) ? prev : data));
        setError(null);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to load inventory';
        console.error('Failed to load inventory:', err);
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
    const entry = dataCache.get<UserInventory>(user.id, 'inventory');
    if (!entry) {
      loadInventory(false);
    } else if (dataCache.isStale(entry)) {
      loadInventory(true);
    }
  }, [user?.id, loadInventory]);

  // Silent background revalidation on window focus / tab return
  useEffect(() => {
    const handleFocusOrVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastRefetchTimeRef.current >= 3000) {
          lastRefetchTimeRef.current = now;
          loadInventory(true);
        }
      }
    };

    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);

    return () => {
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    };
  }, [loadInventory]);

  // Handle Edit Active Bottle
  const handleEditActive = (product: ProductWithDetails) => {
    const purchaseToEdit = product.active_purchase || product.latest_purchase;
    if (!purchaseToEdit) return;

    setEditProduct(product);
    setEditPurchase(purchaseToEdit);
    setEditMode('active_bottle');
    setIsEditModalOpen(true);
  };

  // Handle Edit Unopened Purchase
  const handleEditUnopened = (item: UnopenedInventoryItem) => {
    setEditProduct(item.product);
    setEditPurchase(item.purchase);
    setEditMode('unopened');
    setIsEditModalOpen(true);
  };

  // Handle Start Using Unopened Purchase
  const handleStartUsing = async (item: UnopenedInventoryItem) => {
    if (!user) return;
    setError(null);
    setActionSuccess(null);

    // Check if an active bottle already exists for this product
    const existingActive = inventory.active.find((a) => a.id === item.product.id);
    if (existingActive) {
      setError(
        `A bottle of ${item.product.name} is currently in use. You must finish your active bottle before starting an unopened purchase.`
      );
      return;
    }

    setActivatingId(item.purchase.id);
    try {
      const today = getTodayLocal();
      await db.startUsagePeriod(user.id, {
        product_id: item.product.id,
        purchase_id: item.purchase.id,
        opened_date: today,
      });

      setActionSuccess(`Started using ${item.product.name} (purchased ${formatDisplayDate(item.purchase.purchase_date)}).`);
      await loadInventory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to start using purchase';
      setError(msg);
    } finally {
      setActivatingId(null);
    }
  };

  // Group unopened purchases by product
  const unopenedByProduct = useMemo(() => {
    const map = new Map<string, { product: Product; items: UnopenedInventoryItem[] }>();
    for (const item of inventory.unopened) {
      const existing = map.get(item.product.id);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(item.product.id, {
          product: item.product,
          items: [item],
        });
      }
    }
    return Array.from(map.values());
  }, [inventory.unopened]);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-surface-border">
        <div>
          <span className="text-xs font-medium text-brand-primary mb-1 block">
            Current inventory
          </span>
          <h1 className="text-2xl sm:text-[30px] font-medium tracking-[-0.02em] text-text-primary leading-tight">
            Inventory
          </h1>
          <p className="text-[13px] sm:text-sm text-text-secondary mt-1.5">
            See what you're currently using and what you have waiting.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <Link
            to="/add-inventory"
            className="btn-press inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>Add Inventory</span>
          </Link>
          <Link
            to="/add-product"
            className="btn-press inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-text-primary text-sm font-medium transition-colors cursor-pointer"
          >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>Add Essential</span>
          </Link>
        </div>
      </div>

      {/* Notifications / Feedback */}
      {error && (
        <div className="p-4 rounded-xl bg-status-critical-bg border border-status-critical-border text-xs sm:text-sm text-status-critical-text flex items-center justify-between gap-3 animate-page-in">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-status-critical-fill shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-status-critical-text hover:opacity-75 p-1 cursor-pointer transition-opacity"
            aria-label="Dismiss error"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="p-4 rounded-xl bg-status-healthy-bg border border-status-healthy-border text-xs sm:text-sm text-status-healthy-text flex items-center justify-between gap-3 animate-page-in">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-status-healthy-fill shrink-0" aria-hidden="true" />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="text-status-healthy-text hover:opacity-75 p-1 cursor-pointer transition-opacity"
            aria-label="Dismiss notice"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3 py-2">
          <div className="h-24 skeleton-shimmer rounded-2xl" />
          <div className="h-24 skeleton-shimmer rounded-2xl" />
          <div className="h-24 skeleton-shimmer rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-10">
          {/* ========================================================================= */}
          {/* SECTION 1: ACTIVE INVENTORY                                               */}
          {/* ========================================================================= */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-medium text-text-primary">
                  Active
                </h2>
                <span className="text-xs font-mono tabular-nums text-text-muted">
                  {inventory.active.length}
                </span>
              </div>
              <span className="text-xs text-text-muted">Currently in use</span>
            </div>

            {inventory.active.length === 0 ? (
              <div className="p-6 rounded-2xl border border-dashed border-surface-border bg-surface-card text-center space-y-2">
                <p className="text-sm font-medium text-text-primary">No active essentials</p>
                <p className="text-xs text-text-secondary max-w-sm mx-auto">
                  Start using an unopened purchase or add an essential.
                </p>
                <div className="pt-2">
                  <Link
                    to="/add-product"
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline"
                  >
                    <span>+ Add Essential</span>
                    <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="bg-surface-card border border-surface-border rounded-2xl divide-y divide-surface-border-subtle shadow-[0_1px_2px_rgba(26,29,26,0.04)] overflow-hidden">
                {inventory.active.map((prod, index) => {
                  const metrics = getPredictionMetrics(prod);
                  const backups = prod.unopened_count || 0;

                  return (
                    <div
                      key={prod.id}
                      className={`p-4 sm:px-5 sm:py-4 hover:bg-surface-bg/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 group ${
                        !hasStaggeredRef.current ? 'animate-stagger-in' : ''
                      }`}
                      style={!hasStaggeredRef.current ? getStaggerStyle(index) : undefined}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm sm:text-[15px] font-medium text-text-primary group-hover:text-brand-primary transition-colors">
                            {prod.name}
                          </h3>
                          {prod.brand && (
                            <span className="text-xs text-text-secondary">
                              {prod.brand}
                            </span>
                          )}
                          <span className="text-xs text-text-muted">
                            · {prod.category}
                          </span>
                        </div>

                        {/* Status, Lifespan, Cost & Backup Count */}
                        <div className="flex items-center gap-2 flex-wrap text-xs text-text-secondary">
                          {metrics.urgencyState === 'overdue' ? (
                            <span className="font-mono font-medium tabular-nums text-status-critical-text bg-status-critical-bg border border-status-critical-border px-2 py-0.5 rounded-md inline-flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-status-critical-fill" aria-hidden="true" />
                              <span>{metrics.overdueDays} days overdue</span>
                            </span>
                          ) : metrics.urgencyState === 'running_soon' ? (
                            <span
                              className={`font-mono font-medium tabular-nums px-2 py-0.5 rounded-md border inline-flex items-center gap-1.5 ${
                                metrics.predictedRemainingDays !== null && metrics.predictedRemainingDays < 14
                                  ? 'text-status-attention-text bg-status-attention-bg border-status-attention-border'
                                  : 'text-status-healthy-text bg-status-healthy-bg border-status-healthy-border'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  metrics.predictedRemainingDays !== null && metrics.predictedRemainingDays < 14
                                    ? 'bg-status-attention-fill'
                                    : 'bg-status-healthy-fill'
                                }`}
                                aria-hidden="true"
                              />
                              <span>{metrics.predictedRemainingDays} days remaining</span>
                            </span>
                          ) : (
                            <span className="font-normal text-status-learning-text bg-status-learning-bg border border-status-learning-border px-2 py-0.5 rounded-md">
                              First cycle · Learning baseline
                            </span>
                          )}

                          {metrics.averageLifespan !== null && (
                            <>
                              <span className="text-surface-border" aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums text-text-muted">
                                ~{Math.round(metrics.averageLifespan)}-day expected
                              </span>
                            </>
                          )}

                          {metrics.costPerDay !== null && (
                            <>
                              <span className="text-surface-border" aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums text-text-secondary">
                                ৳{metrics.costPerDay.toFixed(2)}/day
                              </span>
                            </>
                          )}

                          {backups > 0 && (
                            <>
                              <span className="text-surface-border" aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums text-text-primary font-medium">
                                {backups} backup{backups > 1 ? 's' : ''}
                              </span>
                            </>
                          )}

                          {prod.restock_plan && prod.restock_plan.status === 'planned' && (
                            <>
                              <span className="text-surface-border" aria-hidden="true">·</span>
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium ${
                                  isReminderDue(prod.restock_plan.reminder_date)
                                    ? 'bg-status-attention-bg text-status-attention-text border border-status-attention-border'
                                    : 'bg-status-healthy-bg text-status-healthy-text border border-status-healthy-border'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isReminderDue(prod.restock_plan.reminder_date)
                                      ? 'bg-status-attention-fill'
                                      : 'bg-status-healthy-fill'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span>
                                  {isReminderDue(prod.restock_plan.reminder_date)
                                    ? 'Restock due'
                                    : 'Restock planned'}{' '}
                                  · {formatDisplayDate(prod.restock_plan.reminder_date)}
                                </span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <Link
                          to={`/compare?base=${prod.id}`}
                          className="btn-press inline-flex items-center justify-center h-8 px-3 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-xs font-medium text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                          title="Compare with another essential"
                        >
                          Compare
                        </Link>
                        <Link
                          to={`/product/${prod.id}`}
                          className="btn-press inline-flex items-center justify-center h-8 px-3 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-xs font-medium text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                        >
                          View
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleEditActive(prod)}
                          className="btn-press inline-flex items-center justify-center h-8 px-3 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-xs font-medium text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* ========================================================================= */}
          {/* SECTION 2: UNOPENED INVENTORY                                             */}
          {/* ========================================================================= */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-medium text-text-primary">
                  Unopened
                </h2>
                <span className="text-xs font-mono tabular-nums text-text-muted">
                  {inventory.unopened.length}
                </span>
              </div>
              <span className="text-xs text-text-muted">Waiting purchases</span>
            </div>

            {inventory.unopened.length === 0 ? (
              <div className="py-4 px-3 text-xs text-text-muted">
                No unopened purchases.
              </div>
            ) : (
              <div className="space-y-4">
                {unopenedByProduct.map((group, index) => (
                  <div
                    key={group.product.id}
                    className={`bg-surface-card border border-surface-border rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-3 ${
                      !hasStaggeredRef.current ? 'animate-stagger-in' : ''
                    }`}
                    style={
                      !hasStaggeredRef.current
                        ? getStaggerStyle(inventory.active.length + index)
                        : undefined
                    }
                  >
                    {/* Compact Product Group Header */}
                    <div className="flex items-center justify-between pb-3 border-b border-surface-border-subtle">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-text-primary">
                          {group.product.name}
                        </span>
                        {group.product.brand && (
                          <span className="text-xs text-text-secondary">
                            {group.product.brand}
                          </span>
                        )}
                        <span className="text-xs text-text-muted">
                          · {group.product.category}
                        </span>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-text-muted">
                        {group.items.length} unopened
                      </span>
                    </div>

                    {/* Unopened Purchases List (Each individually actionable) */}
                    <div className="divide-y divide-surface-border-subtle">
                      {group.items.map((item) => (
                        <div
                          key={item.purchase.id}
                          className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-surface-subtle border border-surface-border flex items-center justify-center text-text-muted shrink-0">
                              <Archive size={16} strokeWidth={1.5} aria-hidden="true" />
                            </div>

                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap text-xs">
                                <span className="font-medium text-text-primary">
                                  Purchased {formatDisplayDate(item.purchase.purchase_date)}
                                </span>
                                <span className="text-surface-border" aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums font-medium text-text-primary">
                                  ৳{item.purchase.price.toLocaleString()} {item.purchase.currency || 'BDT'}
                                </span>
                                {item.purchase.store_vendor && (
                                  <>
                                    <span className="text-surface-border" aria-hidden="true">·</span>
                                    <span className="text-text-secondary">
                                      {item.purchase.store_vendor}
                                    </span>
                                  </>
                                )}
                                <span className="text-xs font-normal px-2 py-0.5 rounded-md bg-surface-subtle text-text-secondary border border-surface-border">
                                  Unopened
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => handleEditUnopened(item)}
                              className="btn-press inline-flex items-center justify-center h-8 px-3 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-xs font-medium text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartUsing(item)}
                              disabled={activatingId === item.purchase.id}
                              className="btn-press inline-flex items-center justify-center h-8 px-3 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-xs font-medium transition-colors cursor-pointer"
                            >
                              {activatingId === item.purchase.id ? 'Starting...' : 'Start Using'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Reusable Stage 9 Edit Inventory Modal */}
      {editProduct && editPurchase && (
        <EditInventoryModal
          isOpen={isEditModalOpen}
          onClose={() => {
            setIsEditModalOpen(false);
            setEditProduct(null);
            setEditPurchase(null);
          }}
          onSaved={async () => {
            await loadInventory();
            setActionSuccess(
              editMode === 'active_bottle'
                ? 'Active bottle details updated successfully.'
                : 'Unopened purchase updated successfully.'
            );
          }}
          product={editProduct}
          purchase={editPurchase}
          usagePeriod={editMode === 'active_bottle' ? (editProduct as ProductWithDetails).active_usage : null}
          mode={editMode}
        />
      )}
    </div>
  );
};
