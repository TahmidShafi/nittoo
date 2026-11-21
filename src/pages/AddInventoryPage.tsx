// ==============================================================================
// Nittoo Add Inventory Page (/add-inventory)
// Dedicated entry experience for recording physical purchases of tracked essentials
// Defaults to "Keep unopened" (personal consumption inventory model)
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Plus, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { db } from '../lib/dataSource';
import { getTodayLocal } from '../lib/dateUtils';
import { getPredictionMetrics } from '../hooks/usePrediction';
import type {
  Product,
  ProductWithDetails,
  UserInventory,
} from '../types';

export const AddInventoryPage: React.FC = () => {
  usePageMeta({ title: 'Add Purchase to Inventory', noindex: true });

  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const today = getTodayLocal();

  const preselectedId =
    (location.state as { preselectedProductId?: string })?.preselectedProductId ||
    new URLSearchParams(location.search).get('productId');

  // Products & Inventory Data
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [userInventory, setUserInventory] = useState<UserInventory>({ active: [], unopened: [] });
  const [loading, setLoading] = useState(true);

  // Search & Selection State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Form Fields
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('BDT');
  const [storeVendor, setStoreVendor] = useState('');
  const [purchaseSizeValue, setPurchaseSizeValue] = useState('');
  const [usageOption, setUsageOption] = useState<'keep_unopened' | 'start_today'>('keep_unopened');

  // Status & Error
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load user essentials and inventory
  useEffect(() => {
    if (!user) return;
    const userId = user.id;
    let mounted = true;

    async function loadInitialData() {
      try {
        setLoading(true);
        const [products, inv] = await Promise.all([
          db.getAllUserProducts(userId),
          db.getUserInventory(userId),
        ]);

        if (!mounted) return;
        setAllProducts(products);
        setUserInventory(inv);

        // Handle preselection if coming from Product Detail
        if (preselectedId) {
          const match = products.find((p) => p.id === preselectedId);
          if (match) {
            setSelectedProduct(match);
          }
        }
      } catch (err) {
        console.error('Failed to load essentials for add inventory:', err);
        if (mounted) setError('Failed to load essentials list');
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadInitialData();
    return () => {
      mounted = false;
    };
  }, [user, preselectedId]);

  useEffect(() => {
    setPurchaseSizeValue(
      selectedProduct?.size_value !== null && selectedProduct?.size_value !== undefined
        ? String(selectedProduct.size_value)
        : ''
    );
  }, [selectedProduct]);

  // Active status and unopened counts map
  const activeProductMap = useMemo(() => {
    const map = new Map<string, ProductWithDetails>();
    userInventory.active.forEach((p) => map.set(p.id, p));
    return map;
  }, [userInventory.active]);

  const unopenedCountMap = useMemo(() => {
    const map = new Map<string, number>();
    userInventory.unopened.forEach((item) => {
      map.set(item.product.id, (map.get(item.product.id) || 0) + 1);
    });
    return map;
  }, [userInventory.unopened]);

  // Filtered search suggestions
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allProducts;
    return allProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        p.category.toLowerCase().includes(q)
    );
  }, [allProducts, searchQuery]);

  // Selected product active state
  const selectedActiveDetails = selectedProduct ? activeProductMap.get(selectedProduct.id) : null;
  const hasActiveBottle = Boolean(selectedActiveDetails);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!selectedProduct) {
      setError('Please select an essential to add inventory for.');
      return;
    }

    const numPrice = parseFloat(price);
    if (isNaN(numPrice) || numPrice <= 0) {
      setError('Price must be a valid number greater than 0.');
      return;
    }

    if (!purchaseDate) {
      setError('Purchase date is required.');
      return;
    }

    if (purchaseDate > today) {
      setError('Purchase date cannot be in the future.');
      return;
    }

    if (usageOption === 'start_today' && hasActiveBottle) {
      setError(
        `A bottle of ${selectedProduct.name} is currently in use. Please select "Keep unopened" or finish the active bottle first.`
      );
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      const parsedPurchaseSize =
        purchaseSizeValue.trim() !== '' ? Number(purchaseSizeValue) : null;
      if (parsedPurchaseSize !== null && (isNaN(parsedPurchaseSize) || parsedPurchaseSize <= 0)) {
        setError('Pack size must be a valid number greater than 0.');
        return;
      }
      const isDifferentSize =
        parsedPurchaseSize !== null && parsedPurchaseSize !== (selectedProduct.size_value ?? null);

      // 1. Create Purchase
      const purchase = await db.createPurchase(user.id, {
        product_id: selectedProduct.id,
        purchase_date: purchaseDate,
        price: numPrice,
        currency: currency.trim() || 'BDT',
        store_vendor: storeVendor.trim() ? storeVendor.trim() : null,
        size_value: isDifferentSize ? parsedPurchaseSize : null,
        size_unit: isDifferentSize ? (selectedProduct.size_unit ?? null) : null,
      });

      // 2. Start usage if requested and permitted
      if (usageOption === 'start_today') {
        await db.startUsagePeriod(user.id, {
          product_id: selectedProduct.id,
          purchase_id: purchase.id,
          opened_date: today,
        });
      }

      navigate('/inventory');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to record inventory purchase';
      setError(msg);
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Navigation Breadcrumb */}
      <div>
        <Link
          to="/inventory"
          className="btn-press inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors py-1"
        >
          <ArrowLeft size={14} strokeWidth={1.5} aria-hidden="true" />
          <span>Back to Inventory</span>
        </Link>
      </div>

      {/* Header */}
      <div className="border-b border-surface-border pb-5">
        <span className="text-xs font-medium text-brand-primary mb-1 block">
          Inventory entry
        </span>
        <h1 className="text-2xl sm:text-[30px] font-medium tracking-[-0.02em] text-text-primary leading-tight">
          Add Inventory
        </h1>
        <p className="text-[13px] sm:text-sm text-text-secondary mt-1.5">
          Record something you already purchased for a tracked essential.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-status-critical-bg border border-status-critical-border text-xs sm:text-sm text-status-critical-text flex items-center justify-between gap-3 animate-page-in">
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

      {loading ? (
        <div className="py-12 text-center">
          <div className="inline-block w-6 h-6 border-2 border-brand-primary border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-xs text-text-secondary">Loading your essentials...</p>
        </div>
      ) : allProducts.length === 0 ? (
        <div className="bg-surface-card border border-surface-border rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm font-medium text-text-primary">No essentials tracked yet</p>
          <p className="text-xs text-text-secondary max-w-sm mx-auto">
            Before adding inventory, create a tracked essential product definition first.
          </p>
          <Link
            to="/add-product"
            className="btn-press inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-medium transition-colors"
          >
            <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>Add Essential</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* STEP 1: SELECT ESSENTIAL */}
          <div className="bg-surface-card border border-surface-border rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-medium text-text-muted">
                1. Select tracked essential *
              </h2>
              {selectedProduct && (
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="text-xs font-medium text-brand-primary hover:underline cursor-pointer"
                >
                  Change Essential
                </button>
              )}
            </div>

            {selectedProduct ? (
              <div className="p-4 rounded-xl bg-status-healthy-bg/60 border border-status-healthy-border flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-normal text-text-muted block">
                    Selected essential
                  </span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-sm font-medium text-text-primary">
                      {selectedProduct.name}
                    </span>
                    {selectedProduct.brand && (
                      <span className="text-xs text-text-secondary">
                        ({selectedProduct.brand})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-text-secondary mt-1 flex-wrap">
                    <span>{selectedProduct.category}</span>
                    {selectedProduct.size_value && (
                      <>
                        <span className="text-surface-border" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{selectedProduct.size_value} {selectedProduct.size_unit}</span>
                      </>
                    )}
                    <span className="text-surface-border" aria-hidden="true">·</span>
                    <span className="text-brand-primary font-medium">
                      {hasActiveBottle ? 'Active bottle in use' : 'No active bottle'}
                    </span>
                    {Boolean(unopenedCountMap.get(selectedProduct.id)) && (
                      <>
                        <span className="text-surface-border" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{unopenedCountMap.get(selectedProduct.id)} unopened</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search existing essentials..."
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card placeholder:text-text-muted/70"
                />

                <div className="max-h-52 overflow-y-auto divide-y divide-surface-border-subtle border border-surface-border-subtle rounded-xl">
                  {searchResults.length === 0 ? (
                    <div className="p-4 text-center text-xs text-text-muted">
                      No matching essentials found.
                    </div>
                  ) : (
                    searchResults.map((prod) => {
                      const activeDetails = activeProductMap.get(prod.id);
                      const unopenedCount = unopenedCountMap.get(prod.id) || 0;
                      let statusText = 'No active bottle';
                      if (activeDetails) {
                        const m = getPredictionMetrics(activeDetails);
                        if (m.urgencyState === 'overdue') {
                          statusText = `Active bottle: ${m.overdueDays}d overdue`;
                        } else if (m.predictedRemainingDays !== null) {
                          statusText = `Active bottle: ${m.predictedRemainingDays} days remaining`;
                        } else {
                          statusText = 'Active bottle: learning';
                        }
                      }

                      return (
                        <div
                          key={prod.id}
                          className="p-3.5 hover:bg-surface-bg/70 flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="space-y-0.5">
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
                            <div className="text-xs text-text-muted flex items-center gap-1.5 flex-wrap">
                              <span className="text-brand-primary font-medium">Existing essential</span>
                              <span aria-hidden="true">·</span>
                              <span>{statusText}</span>
                              {unopenedCount > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">Unopened: {unopenedCount}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedProduct(prod)}
                            className="btn-press h-8 px-3 rounded-lg border border-surface-border bg-surface-card text-xs font-medium text-text-primary hover:border-brand-primary hover:text-brand-primary transition-colors cursor-pointer shrink-0"
                          >
                            Select
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* STEP 2: PURCHASE DETAILS */}
          {selectedProduct && (
            <div className="bg-surface-card border border-surface-border rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-4">
              <h2 className="text-xs font-medium text-text-muted">
                2. Purchase details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="purchase-date">
                    Purchase Date *
                  </label>
                  <input
                    id="purchase-date"
                    type="date"
                    required
                    max={today}
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    disabled={submitting}
                    className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-card"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="price">
                      Price *
                    </label>
                    <input
                      id="price"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="0.00"
                      disabled={submitting}
                      className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card"
                    />
                  </div>

                  <div>
                    <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="currency">
                      Currency
                    </label>
                    <input
                      id="currency"
                      type="text"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      disabled={submitting}
                      className="w-full h-10 px-2.5 rounded-lg border border-surface-border text-sm font-mono text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card text-center"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="store-vendor">
                  Store / Vendor
                </label>
                <input
                  id="store-vendor"
                  type="text"
                  value={storeVendor}
                  onChange={(e) => setStoreVendor(e.target.value)}
                  placeholder="e.g. Shajgoj, Daraz, local pharmacy"
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card placeholder:text-text-muted/70"
                />
                <p className="text-xs text-text-muted mt-1">
                  Optional — where you bought this purchase.
                </p>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="purchase-size-value">
                  Pack size (if different)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="purchase-size-value"
                    type="number"
                    step="any"
                    min="0.01"
                    value={purchaseSizeValue}
                    onChange={(e) => setPurchaseSizeValue(e.target.value)}
                    placeholder={selectedProduct.size_value ? String(selectedProduct.size_value) : 'Optional'}
                    disabled={submitting}
                    className="flex-1 h-10 px-3 rounded-lg border border-surface-border text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card placeholder:font-sans placeholder:text-text-muted/70"
                  />
                  {selectedProduct.size_unit && (
                    <span className="h-10 px-3 inline-flex items-center rounded-lg border border-surface-border bg-surface-subtle text-xs font-mono text-text-secondary">
                      {selectedProduct.size_unit}
                    </span>
                  )}
                </div>
                <p className="text-xs text-text-muted mt-1">
                  Prefilled with the product default. Only saved on this purchase if changed.
                </p>
              </div>
            </div>
          )}

          {/* STEP 3: WHEN WILL YOU START USING IT? */}
          {selectedProduct && (
            <div className="bg-surface-card border border-surface-border rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(26,29,26,0.04)] space-y-4">
              <h2 className="text-xs font-medium text-text-muted">
                3. When will you start using it?
              </h2>

              <div className="space-y-3">
                {/* Option 1: Keep unopened (DEFAULT) */}
                <label
                  className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                    usageOption === 'keep_unopened'
                      ? 'border-brand-primary bg-status-healthy-bg/50'
                      : 'border-surface-border hover:bg-surface-bg'
                  }`}
                >
                  <input
                    type="radio"
                    name="usage_option"
                    value="keep_unopened"
                    checked={usageOption === 'keep_unopened'}
                    onChange={() => setUsageOption('keep_unopened')}
                    disabled={submitting}
                    className="mt-1 accent-brand-primary"
                  />
                  <div>
                    <span className="text-sm font-medium text-text-primary block">
                      Keep unopened (Recommended for inventory)
                    </span>
                    <span className="text-xs text-text-secondary">
                      Store in inventory as a backup. No usage period is started until you click "Start Using".
                    </span>
                  </div>
                </label>

                {/* Option 2: Start using today */}
                <label
                  className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                    usageOption === 'start_today'
                      ? 'border-brand-primary bg-status-healthy-bg/50'
                      : 'border-surface-border hover:bg-surface-bg'
                  }`}
                >
                  <input
                    type="radio"
                    name="usage_option"
                    value="start_today"
                    checked={usageOption === 'start_today'}
                    onChange={() => setUsageOption('start_today')}
                    disabled={submitting}
                    className="mt-1 accent-brand-primary"
                  />
                  <div>
                    <span className="text-sm font-medium text-text-primary block">
                      Start using today
                    </span>
                    <span className="text-xs text-text-secondary">
                      Begin consumption tracking immediately.
                      {hasActiveBottle && (
                        <span className="text-status-attention-text flex items-start gap-1.5 mt-1 font-medium">
                          <AlertTriangle size={14} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
                          <span>Note: An active bottle is already in use for this essential. Only one bottle can be active at a time.</span>
                        </span>
                      )}
                    </span>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Form Actions */}
          {selectedProduct && (
            <div className="flex items-center justify-end gap-2 pt-2">
              <Link
                to="/inventory"
                className="btn-press inline-flex items-center h-10 px-4 rounded-lg border border-surface-border bg-surface-card text-sm font-medium text-text-primary hover:bg-surface-subtle transition-colors"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="btn-press inline-flex items-center justify-center h-10 px-5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Add to Inventory'}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
};
