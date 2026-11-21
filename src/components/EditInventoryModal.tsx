// ==============================================================================
// Nittoo Edit Current Inventory Modal
// Edits currently active bottle or unopened purchases without altering history
// Follows Linear-inspired design system: restrained surfaces, compact typography
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/dataSource';
import { getTodayLocal } from '../lib/dateUtils';
import { getEffectiveSize } from '../lib/prediction';
import { ModalShell } from './ModalShell';
import {
  PRODUCT_CATEGORIES,
  type Product,
  type Purchase,
  type UsagePeriod,
  type ProductCategory,
  type SizeUnit,
} from '../types';

export interface EditInventoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  product: Product | null;
  purchase: Purchase | null;
  usagePeriod?: UsagePeriod | null;
  mode: 'active_bottle' | 'unopened';
}

const CATEGORIES = PRODUCT_CATEGORIES;

const SIZE_UNITS: SizeUnit[] = ['ml', 'g', 'count'];

export const EditInventoryModal: React.FC<EditInventoryModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  product,
  purchase,
  usagePeriod,
  mode,
}) => {
  const { user } = useAuth();
  const today = getTodayLocal();

  // Product Details
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Skincare');
  const [brand, setBrand] = useState('');
  const [sizeValue, setSizeValue] = useState<string>('');
  const [sizeUnit, setSizeUnit] = useState<SizeUnit>('ml');

  // Purchase Details
  const [purchaseDate, setPurchaseDate] = useState('');
  const [price, setPrice] = useState<string>('');
  const [currency, setCurrency] = useState('BDT');
  const [storeVendor, setStoreVendor] = useState('');
  const [purchaseSizeValue, setPurchaseSizeValue] = useState<string>('');

  // Usage Details (only active bottle)
  const [openedDate, setOpenedDate] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && product && purchase) {
      setName(product.name || '');
      setCategory(product.category || 'Skincare');
      setBrand(product.brand || '');
      setSizeValue(product.size_value !== null && product.size_value !== undefined ? String(product.size_value) : '');
      setSizeUnit(product.size_unit || 'ml');

      setPurchaseDate(purchase.purchase_date || '');
      setPrice(String(purchase.price ?? ''));
      setCurrency(purchase.currency || 'BDT');
      setStoreVendor(purchase.store_vendor || '');
      const eff = getEffectiveSize(purchase, product);
      setPurchaseSizeValue(
        eff.size_value !== null && eff.size_value !== undefined ? String(eff.size_value) : ''
      );

      if (mode === 'active_bottle' && usagePeriod) {
        setOpenedDate(usagePeriod.opened_date || '');
      } else {
        setOpenedDate('');
      }
      setError(null);
    }
  }, [isOpen, product, purchase, usagePeriod, mode]);

  if (!product || !purchase) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    // Validations
    if (!name.trim()) {
      setError('Product name is required.');
      return;
    }
    if (!category) {
      setError('Product category is required.');
      return;
    }
    if (sizeValue && (isNaN(Number(sizeValue)) || Number(sizeValue) <= 0)) {
      setError('Size value must be greater than zero.');
      return;
    }
    if (
      purchaseSizeValue.trim() !== '' &&
      (isNaN(Number(purchaseSizeValue)) || Number(purchaseSizeValue) <= 0)
    ) {
      setError('Purchase pack size must be greater than zero.');
      return;
    }
    if (!purchaseDate) {
      setError('Purchase date is required.');
      return;
    }
    if (price === '' || isNaN(Number(price)) || Number(price) < 0) {
      setError('Purchase price cannot be negative.');
      return;
    }
    if (!currency.trim()) {
      setError('Currency is required.');
      return;
    }

    if (mode === 'active_bottle') {
      if (!openedDate) {
        setError('Opened date is required.');
        return;
      }
      if (openedDate > today) {
        setError('Opened date cannot be in the future.');
        return;
      }
      if (openedDate < purchaseDate) {
        setError('Opened date cannot be earlier than purchase date.');
        return;
      }
    }

    setSubmitting(true);
    try {
      // 1. Update Product
      await db.updateProduct(user.id, product.id, {
        name: name.trim(),
        category,
        brand: brand.trim() || null,
        size_value: sizeValue ? Number(sizeValue) : null,
        size_unit: sizeValue ? sizeUnit : null,
      });

      const productDefaultSize = sizeValue ? Number(sizeValue) : null;
      const parsedPurchaseSize =
        purchaseSizeValue.trim() !== '' ? Number(purchaseSizeValue) : null;
      const isDifferentSize =
        parsedPurchaseSize !== null && parsedPurchaseSize !== productDefaultSize;

      // 2. Update Purchase
      await db.updatePurchase(user.id, purchase.id, {
        purchase_date: purchaseDate,
        price: Number(price),
        currency: currency.trim() || 'BDT',
        store_vendor: storeVendor.trim() ? storeVendor.trim() : null,
        size_value: isDifferentSize ? parsedPurchaseSize : null,
        size_unit: isDifferentSize ? (sizeValue ? sizeUnit : (product.size_unit ?? null)) : null,
      });

      // 3. Update Usage Period if active bottle
      if (mode === 'active_bottle' && usagePeriod) {
        await db.updateUsagePeriod(user.id, usagePeriod.id, {
          opened_date: openedDate,
        });
      }

      onSaved();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save changes';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === 'active_bottle' ? 'Edit Current Bottle' : 'Edit Unopened Purchase';
  const subtitle =
    mode === 'active_bottle'
      ? 'Update product identity, acquisition, or opened date for this active bottle.'
      : 'Update product identity or acquisition details for this stored purchase.';

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={title}
      panelClassName="w-full max-w-lg bg-surface-card rounded-2xl border border-surface-border shadow-[0_8px_24px_rgba(26,29,26,0.08)] p-6 space-y-5 max-h-[90vh] overflow-y-auto"
    >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-surface-border-subtle">
          <div>
            <span className="text-xs font-medium text-brand-primary block mb-1">
              Inventory management
            </span>
            <h2 className="text-lg font-medium text-text-primary">{title}</h2>
            <p className="text-xs text-text-secondary mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-subtle cursor-pointer transition-colors"
            aria-label="Close dialog"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="p-3 rounded-lg bg-status-critical-bg border border-status-critical-border text-status-critical-text text-xs flex items-start gap-2">
            <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span className="font-normal leading-relaxed">{error}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5 text-xs">
          {/* Section: Product Details */}
          <div className="space-y-3">
            <span className="text-xs font-medium text-text-muted block border-b border-surface-border-subtle pb-1.5">
              Product Details
            </span>

            <div className="space-y-1.5">
              <label htmlFor="edit-product-name" className="font-medium text-text-primary block">
                Product Name <span className="text-status-critical-text">*</span>
              </label>
              <input
                id="edit-product-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. CeraVe Hydrating Cleanser"
                required
                className="w-full h-10 px-3 rounded-lg border border-surface-border bg-surface-bg/60 focus:bg-surface-card text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="edit-brand" className="font-medium text-text-primary block">
                  Brand <span className="text-text-muted font-normal">(optional)</span>
                </label>
                <input
                  id="edit-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. CeraVe"
                  className="w-full h-10 px-3 rounded-lg border border-surface-border bg-surface-bg/60 focus:bg-surface-card text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-category" className="font-medium text-text-primary block">
                  Category <span className="text-status-critical-text">*</span>
                </label>
                <select
                  id="edit-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProductCategory)}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border bg-surface-card text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 cursor-pointer"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="edit-size-val" className="font-medium text-text-primary block">
                  Size Value
                </label>
                <input
                  id="edit-size-val"
                  type="number"
                  step="any"
                  min="0.1"
                  value={sizeValue}
                  onChange={(e) => setSizeValue(e.target.value)}
                  placeholder="e.g. 236"
                  className="w-full h-10 px-3 rounded-lg border border-surface-border bg-surface-bg/60 focus:bg-surface-card text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-size-unit" className="font-medium text-text-primary block">
                  Unit
                </label>
                <select
                  id="edit-size-unit"
                  value={sizeUnit}
                  onChange={(e) => setSizeUnit(e.target.value as SizeUnit)}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border bg-surface-card text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 cursor-pointer"
                >
                  {SIZE_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Section: Purchase Details */}
          <div className="space-y-3 pt-2">
            <span className="text-xs font-medium text-text-muted block border-b border-surface-border-subtle pb-1.5">
              Purchase Details
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5 sm:col-span-1">
                <label htmlFor="edit-purchase-date" className="font-medium text-text-primary block">
                  Purchase Date <span className="text-status-critical-text">*</span>
                </label>
                <input
                  id="edit-purchase-date"
                  type="date"
                  value={purchaseDate}
                  max={today}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-lg border border-surface-border bg-surface-card text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-1">
                <label htmlFor="edit-price" className="font-medium text-text-primary block">
                  Price (৳) <span className="text-status-critical-text">*</span>
                </label>
                <input
                  id="edit-price"
                  type="number"
                  step="any"
                  min="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0"
                  required
                  className="w-full h-10 px-3 rounded-lg border border-surface-border bg-surface-bg/60 focus:bg-surface-card text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-1">
                <label htmlFor="edit-currency" className="font-medium text-text-primary block">
                  Currency
                </label>
                <input
                  id="edit-currency"
                  type="text"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border bg-surface-bg/60 focus:bg-surface-card text-sm font-mono text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-purchase-size-value" className="font-medium text-text-primary block">
                Pack size (if different)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="edit-purchase-size-value"
                  type="number"
                  step="any"
                  min="0.01"
                  value={purchaseSizeValue}
                  onChange={(e) => setPurchaseSizeValue(e.target.value)}
                  placeholder={sizeValue || 'Optional'}
                  className="flex-1 h-10 px-3 rounded-lg border border-surface-border bg-surface-bg/60 focus:bg-surface-card text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
                />
                {(sizeValue ? sizeUnit : product.size_unit) && (
                  <span className="h-10 px-3 inline-flex items-center rounded-lg border border-surface-border bg-surface-subtle text-xs font-mono text-text-secondary">
                    {sizeValue ? sizeUnit : product.size_unit}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-store-vendor" className="font-medium text-text-primary block">
                Store / Vendor
              </label>
              <input
                id="edit-store-vendor"
                type="text"
                value={storeVendor}
                onChange={(e) => setStoreVendor(e.target.value)}
                placeholder="e.g. Shajgoj, Daraz, local pharmacy"
                className="w-full h-10 px-3 rounded-lg border border-surface-border bg-surface-bg/60 focus:bg-surface-card text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 placeholder:text-text-muted/70"
              />
              <p className="text-xs text-text-muted">
                Optional — where you bought this purchase.
              </p>
            </div>
          </div>

          {/* Section: Usage Details (Active Bottle Only) */}
          {mode === 'active_bottle' && (
            <div className="space-y-3 pt-2">
              <span className="text-xs font-medium text-text-muted block border-b border-surface-border-subtle pb-1.5">
                Usage Details
              </span>

              <div className="space-y-1.5">
                <label htmlFor="edit-opened-date" className="font-medium text-text-primary block">
                  Opened Date <span className="text-status-critical-text">*</span>
                </label>
                <input
                  id="edit-opened-date"
                  type="date"
                  value={openedDate}
                  min={purchaseDate || undefined}
                  max={today}
                  onChange={(e) => setOpenedDate(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-lg border border-surface-border bg-surface-card text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 cursor-pointer"
                />
                <p className="text-xs text-text-muted mt-1">
                  Must be on or after purchase date ({purchaseDate || 'N/A'}) and cannot be in the future.
                </p>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-surface-border-subtle">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn-press h-9 px-4 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-text-primary font-medium transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-press h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white font-medium transition-colors disabled:opacity-60 cursor-pointer flex items-center gap-1.5"
            >
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
    </ModalShell>
  );
};
