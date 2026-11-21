// ==============================================================================
// Nittoo Add Product Page
// Free-form Product Creation, Live Existing Product Suggestions, and Repeat Purchases
// Premium product onboarding layout with clear logical groupings
// ==============================================================================

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { AlertCircle, Archive, ArrowRight, Camera, Search, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { db } from '../lib/dataSource';
import { getTodayLocal } from '../lib/dateUtils';
import { PRODUCT_CATEGORIES, type Product, type ProductCategory, type SizeUnit } from '../types';
import {
  searchExternalProducts,
  lookupExternalProductByBarcode,
  validateBarcode,
  BarcodeValidationError,
  MIN_SEARCH_QUERY_LENGTH,
  type DiscoveryProduct,
} from '../lib/discovery';

const BarcodeScannerModal = React.lazy(() => import('../components/BarcodeScannerModal'));

export const AddProductPage: React.FC = () => {
  usePageMeta({ title: 'Add Essential', noindex: true });

  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const today = getTodayLocal();

  const preselectedId =
    (location.state as { preselectedProductId?: string })?.preselectedProductId ||
    new URLSearchParams(location.search).get('productId');

  // Form Fields State
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Skincare');
  const [brand, setBrand] = useState('');
  const [sizeValue, setSizeValue] = useState('');
  const [sizeUnit, setSizeUnit] = useState<SizeUnit>('ml');
  const [price, setPrice] = useState('');
  const [storeVendor, setStoreVendor] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [openedDate, setOpenedDate] = useState(today);
  const [usageOption, setUsageOption] = useState<'start_today' | 'keep_unopened'>('start_today');

  // Duplicate / Existing Product Suggestion State
  const [existingProducts, setExistingProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [purchaseSizeValue, setPurchaseSizeValue] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  // External Discovery State
  const [discoveryResults, setDiscoveryResults] = useState<DiscoveryProduct[]>([]);
  const [isSearchingDiscovery, setIsSearchingDiscovery] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [discoveryStatus, setDiscoveryStatus] = useState<
    'idle' | 'searching' | 'results' | 'no_results' | 'error'
  >('idle');
  const [prefillNotice, setPrefillNotice] = useState<string | null>(null);
  const discoveryAbortRef = useRef<AbortController | null>(null);

  // Barcode Lookup State
  const [barcodeInput, setBarcodeInput] = useState('');
  const [isLookingUpBarcode, setIsLookingUpBarcode] = useState(false);
  const [barcodeResult, setBarcodeResult] = useState<DiscoveryProduct | null>(null);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const [barcodeStatus, setBarcodeStatus] = useState<
    'idle' | 'loading' | 'found' | 'not_found' | 'error'
  >('idle');
  const [showBarcodeSection, setShowBarcodeSection] = useState(false);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);

  // Status & Error States
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeBottleWarning, setActiveBottleWarning] = useState<string | null>(null);

  const suggestionsRef = useRef<HTMLDivElement>(null);

  // Load current user's existing products for client-side search & auto-select preselected product
  useEffect(() => {
    if (!user) return;
    const userId = user.id;
    let mounted = true;

    async function loadProducts() {
      try {
        const products = await db.getAllUserProducts(userId);
        if (mounted) {
          setExistingProducts(products);
          if (preselectedId) {
            const match = products.find((p) => p.id === preselectedId);
            if (match) {
              setSelectedProduct(match);
              setName(match.name);
              setCategory(match.category);
              setBrand(match.brand || '');
              setSizeValue(match.size_value ? String(match.size_value) : '');
              setSizeUnit(match.size_unit || 'ml');
            }
          }
        }
      } catch (err) {
        console.error('Failed to load existing products for suggestion lookup:', err);
      }
    }

    loadProducts();
    return () => {
      mounted = false;
    };
  }, [user, preselectedId]);

  // Handle outside click to close suggestion dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (suggestionsRef.current && !suggestionsRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter existing products based on user query
  const trimmedName = name.trim().toLowerCase();
  const suggestions = existingProducts.filter((p) => {
    if (!trimmedName) return false;
    if (selectedProduct && selectedProduct.id === p.id) return false;
    const matchName = p.name.toLowerCase().includes(trimmedName);
    const matchBrand = p.brand ? p.brand.toLowerCase().includes(trimmedName) : false;
    return matchName || matchBrand;
  });

  // When user selects an existing product
  const handleSelectExisting = (product: Product) => {
    setSelectedProduct(product);
    setName(product.name);
    setCategory(product.category);
    setBrand(product.brand || '');
    setSizeValue(product.size_value ? String(product.size_value) : '');
    setSizeUnit(product.size_unit || 'ml');
    setPurchaseSizeValue(product.size_value ? String(product.size_value) : '');
    setShowSuggestions(false);
    setError(null);
  };

  // Revert back to New Product Mode
  const handleDeselectExisting = () => {
    setSelectedProduct(null);
    setError(null);
  };

  // Perform external catalog search
  const performDiscoverySearch = (query: string) => {
    const clean = query.trim();
    if (clean.length < MIN_SEARCH_QUERY_LENGTH) {
      setDiscoveryResults([]);
      setDiscoveryStatus('idle');
      setDiscoveryError(null);
      return;
    }

    if (discoveryAbortRef.current) {
      discoveryAbortRef.current.abort();
    }

    const abortController = new AbortController();
    discoveryAbortRef.current = abortController;

    setIsSearchingDiscovery(true);
    setDiscoveryStatus('searching');
    setDiscoveryError(null);

    searchExternalProducts(clean, { signal: abortController.signal, limit: 6 })
      .then((results) => {
        if (abortController.signal.aborted) return;
        setDiscoveryResults(results);
        setIsSearchingDiscovery(false);
        setDiscoveryStatus(results.length > 0 ? 'results' : 'no_results');
      })
      .catch((err: unknown) => {
        if (abortController.signal.aborted) return;
        setIsSearchingDiscovery(false);
        if ((err as Error)?.name !== 'AbortError') {
          setDiscoveryError('Product discovery is temporarily unavailable. You can continue manually.');
          setDiscoveryStatus('error');
        }
      });
  };

  // Debounced search on name change
  useEffect(() => {
    if (selectedProduct) return;
    const timer = setTimeout(() => {
      if (name.trim().length >= MIN_SEARCH_QUERY_LENGTH) {
        performDiscoverySearch(name);
      } else {
        setDiscoveryResults([]);
        setDiscoveryStatus('idle');
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [name, selectedProduct]);

  // When user selects a discovery result
  const handleSelectDiscovery = (item: DiscoveryProduct) => {
    setName(item.name);
    if (item.brand) setBrand(item.brand);
    if (item.category) setCategory(item.category);
    if (item.sizeValue !== undefined && item.sizeValue !== null) {
      setSizeValue(String(item.sizeValue));
    }
    if (item.sizeUnit) {
      setSizeUnit(item.sizeUnit);
    }

    // Check if this product matches an existing essential the user already tracks
    const existingMatch = existingProducts.find(
      (p) =>
        p.name.toLowerCase() === item.name.toLowerCase() &&
        (!item.brand || (p.brand && p.brand.toLowerCase() === item.brand.toLowerCase()))
    );

    if (existingMatch) {
      setSelectedProduct(existingMatch);
      setPrefillNotice(
        `Prefilled "${item.name}" from public catalog and linked to your existing tracked essential.`
      );
    } else {
      setSelectedProduct(null);
      setPrefillNotice(
        `Prefilled "${item.name}" from public catalog. You can review and edit every field below.`
      );
    }

    setDiscoveryResults([]);
    setDiscoveryStatus('idle');
    setShowSuggestions(false);
    setError(null);
  };

  // Perform barcode lookup
  const handleBarcodeLookup = async (inputCode?: string) => {
    const codeToLookup = inputCode !== undefined ? inputCode : barcodeInput;
    setBarcodeError(null);

    // 1. Deterministic local validation before any network call
    const validation = validateBarcode(codeToLookup);
    if (!validation.valid || !validation.normalized) {
      setBarcodeError(validation.error || 'Invalid barcode. Check the number and try again.');
      setBarcodeStatus('error');
      return;
    }

    setBarcodeInput(validation.normalized);
    setIsLookingUpBarcode(true);
    setBarcodeStatus('loading');
    setBarcodeResult(null);

    try {
      const product = await lookupExternalProductByBarcode(validation.normalized);
      setIsLookingUpBarcode(false);
      if (product) {
        setBarcodeResult(product);
        setBarcodeStatus('found');
      } else {
        setBarcodeStatus('not_found');
        setBarcodeError('No product found for this barcode. You can enter the product manually.');
      }
    } catch (err: unknown) {
      setIsLookingUpBarcode(false);
      setBarcodeStatus('error');
      if (err instanceof BarcodeValidationError) {
        setBarcodeError(err.message);
      } else {
        setBarcodeError('Product discovery is temporarily unavailable. You can enter the product manually.');
      }
    }
  };

  // When a barcode is detected by the camera scanner
  const handleBarcodeScanned = (detectedCode: string) => {
    setIsScannerModalOpen(false);
    setBarcodeInput(detectedCode);
    handleBarcodeLookup(detectedCode);
  };

  // When user clicks "Use this" on a discovered barcode product
  const handleApplyBarcodeResult = (item: DiscoveryProduct) => {
    setName(item.name);
    if (item.brand) setBrand(item.brand);
    if (item.category) setCategory(item.category);
    if (item.sizeValue !== undefined && item.sizeValue !== null) {
      setSizeValue(String(item.sizeValue));
    }
    if (item.sizeUnit) {
      setSizeUnit(item.sizeUnit);
    }

    // Check if this product matches an existing essential the user already tracks
    const existingMatch = existingProducts.find(
      (p) =>
        p.name.toLowerCase() === item.name.toLowerCase() &&
        (!item.brand || (p.brand && p.brand.toLowerCase() === item.brand.toLowerCase()))
    );

    if (existingMatch) {
      setSelectedProduct(existingMatch);
      setPrefillNotice(
        `Prefilled "${item.name}" from barcode and linked to your existing tracked essential.`
      );
    } else {
      setSelectedProduct(null);
      setPrefillNotice(
        `Prefilled "${item.name}" from barcode. You can review and edit every field below.`
      );
    }

    setBarcodeResult(null);
    setBarcodeStatus('idle');
    setShowSuggestions(false);
    setError(null);
  };

  // Validation
  const validateForm = (): string | null => {
    const cleanName = name.trim();
    if (!cleanName) {
      return 'Product name is required';
    }

    if (!category) {
      return 'Category is required';
    }

    const numPrice = Number(price);
    if (price.trim() === '' || isNaN(numPrice) || numPrice < 0) {
      return 'Please enter a valid purchase price (cannot be negative)';
    }

    if (sizeValue.trim() !== '') {
      const numSize = Number(sizeValue);
      if (isNaN(numSize) || numSize <= 0) {
        return 'Size value must be greater than zero when provided';
      }
    }

    if (!purchaseDate) {
      return 'Purchase date is required';
    }

    if (usageOption === 'start_today') {
      if (!openedDate) {
        return 'Opened date is required';
      }

      if (openedDate < purchaseDate) {
        return 'Opened date cannot be earlier than purchase date';
      }
    }

    return null;
  };

  // Submission Flow
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setActiveBottleWarning(null);

    if (!user) {
      setError('You must be logged in to add a product');
      return;
    }

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    const parsedPrice = Number(price);
    const parsedSize = sizeValue.trim() !== '' ? Number(sizeValue) : null;

    try {
      let targetProductId = selectedProduct?.id;

      // 1. If not an existing product, create new product record
      if (!targetProductId) {
        const newProduct = await db.createProduct(user.id, {
          name: name.trim(),
          category,
          brand: brand.trim() ? brand.trim() : null,
          size_value: parsedSize,
          size_unit: parsedSize ? sizeUnit : null,
        });
        targetProductId = newProduct.id;
      }

      // 2. Create the purchase record
      const parsedPurchaseSize =
        selectedProduct && purchaseSizeValue.trim() !== '' ? Number(purchaseSizeValue) : null;
      if (parsedPurchaseSize !== null && (isNaN(parsedPurchaseSize) || parsedPurchaseSize <= 0)) {
        setError('Pack size must be a valid number greater than 0.');
        setSubmitting(false);
        return;
      }
      const isDifferentPurchaseSize =
        Boolean(selectedProduct) &&
        parsedPurchaseSize !== null &&
        parsedPurchaseSize !== (selectedProduct?.size_value ?? null);

      let newPurchase;
      try {
        newPurchase = await db.createPurchase(user.id, {
          product_id: targetProductId,
          purchase_date: purchaseDate,
          price: parsedPrice,
          currency: 'BDT',
          store_vendor: storeVendor.trim() ? storeVendor.trim() : null,
          size_value: isDifferentPurchaseSize ? parsedPurchaseSize : null,
          size_unit: isDifferentPurchaseSize ? (selectedProduct?.size_unit ?? null) : null,
        });
      } catch (purErr: unknown) {
        const msg = purErr instanceof Error ? purErr.message : 'Failed to create purchase';
        setError(`Product saved, but failed to log purchase: ${msg}`);
        setSubmitting(false);
        return;
      }

      // If user chose "Keep unopened"
      if (usageOption === 'keep_unopened') {
        navigate('/dashboard', {
          replace: true,
          state: {
            infoNotice: 'Purchase saved as unopened.',
          },
        });
        return;
      }

      // If user chose "Start using today": check if active bottle already exists
      const existingHistory = await db.getProductHistory(targetProductId, user.id);
      if (existingHistory?.active_usage) {
        setError(
          'This product already has an active bottle in use. Only one bottle can be active at a time. Select "Keep unopened" to record this purchase as a backup.'
        );
        setSubmitting(false);
        return;
      }

      // 3. Start active usage period
      try {
        await db.startUsagePeriod(user.id, {
          product_id: targetProductId,
          purchase_id: newPurchase.id,
          opened_date: openedDate,
        });

        navigate('/dashboard', { replace: true });
      } catch (usageErr: unknown) {
        const msg = usageErr instanceof Error ? usageErr.message : 'Failed to start usage';
        setError(`Purchase recorded, but failed to start usage: ${msg}`);
        setSubmitting(false);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'An error occurred';
      setError(msg);
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-2">
      {/* Header */}
      <div className="mb-6">
        <span className="text-xs font-medium text-brand-primary block mb-1">
          Product tracking
        </span>
        <h1 className="text-2xl sm:text-[30px] font-medium tracking-[-0.02em] text-text-primary leading-tight">
          Add Essential
        </h1>
        <p className="text-[13px] sm:text-sm text-text-secondary mt-1.5">
          Log a purchase and start tracking its usage lifecycle.
        </p>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-status-critical-bg border border-status-critical-border text-status-critical-text text-xs font-normal flex items-start justify-between gap-3 animate-page-in">
          <div className="flex items-start gap-2">
            <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span className="leading-relaxed">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-status-critical-text hover:opacity-75 p-0.5 cursor-pointer transition-opacity"
            aria-label="Dismiss error"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Active Bottle Notice */}
      {activeBottleWarning && (
        <div className="mb-5 p-4 rounded-xl bg-status-attention-bg border border-status-attention-border text-status-attention-text text-xs font-normal">
          {activeBottleWarning}
        </div>
      )}

      {/* Form Container */}
      <div className="bg-surface-card border border-surface-border rounded-2xl p-6 sm:p-8 shadow-[0_1px_2px_rgba(26,29,26,0.04)]">
        {/* Repeat Purchase Badge */}
        {selectedProduct && (
          <div className="mb-6 p-3.5 rounded-xl bg-status-healthy-bg border border-status-healthy-border flex items-center justify-between gap-3 text-xs animate-page-in">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-1.5 h-1.5 rounded-full bg-status-healthy-fill" aria-hidden="true" />
              <span className="font-medium text-status-healthy-text">
                Existing Essential
              </span>
              <span className="text-text-secondary hidden sm:inline">
                · You're adding another purchase of an existing essential.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDeselectExisting}
                className="btn-press text-text-secondary hover:text-text-primary font-medium hover:underline cursor-pointer"
              >
                Deselect
              </button>
            </div>
          </div>
        )}

        {/* Prefill Notice Banner */}
        {prefillNotice && (
          <div className="mb-5 p-3.5 rounded-xl bg-status-healthy-bg border border-status-healthy-border text-status-healthy-text text-xs flex items-center justify-between gap-2 animate-page-in">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-status-healthy-fill shrink-0" aria-hidden="true" />
              <span>{prefillNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setPrefillNotice(null)}
              className="text-status-healthy-text hover:opacity-75 p-0.5 cursor-pointer transition-opacity"
              aria-label="Close notice"
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* GROUP 1: PRODUCT IDENTITY */}
          <div className="space-y-4">
            <h3 className="text-xs font-medium text-text-muted pb-2 border-b border-surface-border-subtle">
              Product identity
            </h3>

            {/* Product Name (Free-form with suggestions) */}
            <div className="relative" ref={suggestionsRef}>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  className="block text-[13px] font-medium text-text-primary"
                  htmlFor="product-name"
                >
                  Product Name *
                </label>
                {name.trim().length >= MIN_SEARCH_QUERY_LENGTH && !selectedProduct && (
                  <button
                    type="button"
                    onClick={() => performDiscoverySearch(name)}
                    disabled={isSearchingDiscovery}
                    className="text-xs font-medium text-brand-primary hover:underline inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Search size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>{isSearchingDiscovery ? 'Searching catalog...' : 'Search public catalog'}</span>
                  </button>
                )}
              </div>
              <input
                id="product-name"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setShowSuggestions(true);
                  if (selectedProduct && e.target.value !== selectedProduct.name) {
                    setSelectedProduct(null);
                  }
                }}
                onFocus={() => {
                  setIsSearchFocused(true);
                  setShowSuggestions(true);
                }}
                placeholder="e.g. CeraVe Hydrating Facial Cleanser, Dove Soap, etc."
                disabled={submitting}
                autoComplete="off"
                className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:text-text-muted/70"
              />

              {/* Suggestions Popover */}
              {showSuggestions && isSearchFocused && suggestions.length > 0 && !selectedProduct && (
                <div className="absolute z-20 top-full left-0 right-0 mt-1.5 bg-surface-card border border-surface-border rounded-xl shadow-[0_8px_24px_rgba(26,29,26,0.08)] max-h-56 overflow-y-auto divide-y divide-surface-border-subtle animate-page-in">
                  <div className="px-3.5 py-2 bg-surface-bg text-xs font-medium text-text-muted">
                    Existing tracked essentials
                  </div>
                  {suggestions.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectExisting(p)}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-surface-bg transition-colors flex items-center justify-between group cursor-pointer"
                    >
                      <div>
                        <span className="text-sm font-medium text-text-primary group-hover:text-brand-primary transition-colors">
                          {p.name}
                        </span>
                        <span className="text-xs text-text-secondary block">
                          {[p.brand, p.category, p.size_value ? `${p.size_value} ${p.size_unit}` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-brand-primary opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1">
                        <span>Select</span>
                        <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                  <div className="px-3.5 py-2.5 bg-surface-bg text-xs text-text-secondary flex items-center justify-between">
                    <span>Not in the list?</span>
                    <button
                      type="button"
                      onClick={() => setShowSuggestions(false)}
                      className="text-brand-primary font-medium hover:underline cursor-pointer"
                    >
                      + Add as brand new product
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Optional Barcode Lookup Option */}
            {!selectedProduct && (
              <div className="pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-text-secondary">Have a product barcode?</span>
                  <button
                    type="button"
                    onClick={() => setShowBarcodeSection((prev) => !prev)}
                    className="text-xs font-medium text-brand-primary hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>{showBarcodeSection ? 'Hide Barcode Lookup' : 'Scan / Enter Barcode'}</span>
                  </button>
                </div>

                {showBarcodeSection && (
                  <div className="mt-3 p-4 rounded-xl bg-surface-bg border border-surface-border animate-page-in space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="barcode-input" className="block text-xs font-medium text-text-secondary">
                        Barcode / UPC / EAN
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsScannerModalOpen(true)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-surface-card border border-surface-border text-text-primary hover:bg-surface-subtle text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Camera size={14} strokeWidth={1.5} className="text-text-muted" aria-hidden="true" />
                        <span>Scan with Camera</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        id="barcode-input"
                        type="text"
                        value={barcodeInput}
                        onChange={(e) => {
                          setBarcodeInput(e.target.value);
                          setBarcodeError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleBarcodeLookup();
                          }
                        }}
                        placeholder="e.g. 012345678905 or 3337872412488"
                        className="flex-1 h-10 px-3 rounded-lg border border-surface-border text-sm font-mono tabular-nums bg-surface-card text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 placeholder:font-sans placeholder:text-text-muted/70"
                      />
                      <button
                        type="button"
                        onClick={() => handleBarcodeLookup()}
                        disabled={isLookingUpBarcode || !barcodeInput.trim()}
                        className="h-10 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                      >
                        {isLookingUpBarcode ? (
                          <>
                            <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            <span>Finding...</span>
                          </>
                        ) : (
                          <span>Find Product</span>
                        )}
                      </button>
                    </div>

                    {/* Validation Error Feedback */}
                    {barcodeError && (
                      <p className="text-xs text-status-critical-text font-normal">
                        {barcodeError}
                      </p>
                    )}

                    {/* Barcode Discovered Result Card */}
                    {barcodeStatus === 'found' && barcodeResult && (
                      <div className="p-3.5 rounded-lg bg-surface-card border border-status-healthy-border space-y-2 animate-page-in">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-[11px] font-medium text-status-healthy-text bg-status-healthy-bg px-2 py-0.5 rounded-md border border-status-healthy-border">
                              Product found
                            </span>
                            <h4 className="text-sm font-medium text-text-primary mt-1.5">
                              {barcodeResult.name}
                            </h4>
                            <p className="text-xs text-text-secondary">
                              {[
                                barcodeResult.brand,
                                barcodeResult.category,
                                barcodeResult.sizeValue
                                  ? `${barcodeResult.sizeValue} ${barcodeResult.sizeUnit || ''}`
                                  : barcodeResult.rawSize,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            {barcodeResult.barcode && (
                              <p className="text-xs font-mono tabular-nums text-text-muted mt-0.5">
                                Barcode: {barcodeResult.barcode}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleApplyBarcodeResult(barcodeResult)}
                            className="h-9 px-3 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
                          >
                            Use this
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Public Catalog Discovery Results */}
            {!selectedProduct &&
              name.trim().length >= MIN_SEARCH_QUERY_LENGTH &&
              discoveryStatus !== 'idle' && (
                <div className="p-4 rounded-xl bg-surface-bg border border-surface-border animate-page-in">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-text-primary">
                        Public catalog matches
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface-subtle text-text-muted font-normal">
                        Optional enrichment
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscoveryResults([]);
                        setDiscoveryStatus('idle');
                      }}
                      className="text-text-muted hover:text-text-primary text-xs font-medium p-1 cursor-pointer transition-colors"
                      aria-label="Dismiss catalog suggestions"
                    >
                      Dismiss
                    </button>
                  </div>

                  {discoveryStatus === 'searching' && (
                    <div className="py-3 flex items-center gap-2.5 text-xs text-text-secondary">
                      <span className="w-3.5 h-3.5 border-2 border-brand-primary/30 border-t-brand-primary rounded-full animate-spin" />
                      <span>Searching public catalog for "{name.trim()}"...</span>
                    </div>
                  )}

                  {discoveryStatus === 'results' && (
                    <div className="space-y-2 mt-2">
                      <p className="text-xs text-text-muted mb-2">
                        Select a product below to prefill details. Price and dates remain user-controlled.
                      </p>
                      <div className="divide-y divide-surface-border-subtle rounded-xl bg-surface-card border border-surface-border overflow-hidden">
                        {discoveryResults.map((item) => (
                          <div
                            key={item.externalId}
                            className="p-3 hover:bg-surface-bg/70 transition-colors flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={`${item.name} thumbnail`}
                                  className="w-10 h-10 object-contain rounded-lg bg-surface-card border border-surface-border p-0.5 shrink-0"
                                  loading="lazy"
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = 'none';
                                  }}
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-surface-subtle border border-surface-border flex items-center justify-center text-text-muted shrink-0">
                                  <Archive size={16} strokeWidth={1.5} aria-hidden="true" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-text-primary truncate">
                                  {item.name}
                                </div>
                                <div className="text-xs text-text-muted truncate">
                                  {[
                                    item.brand,
                                    item.category || item.rawCategory,
                                    item.sizeValue
                                      ? `${item.sizeValue} ${item.sizeUnit}`
                                      : item.rawSize,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleSelectDiscovery(item)}
                              className="btn-press shrink-0 h-9 px-3 rounded-lg bg-status-healthy-bg hover:bg-brand-primary text-brand-primary hover:text-white text-xs font-medium transition-colors flex items-center justify-center cursor-pointer"
                            >
                              Use this
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {discoveryStatus === 'no_results' && (
                    <div className="py-2 text-xs text-text-secondary">
                      No matching products found in public catalog. You can continue entering details manually below.
                    </div>
                  )}

                  {discoveryStatus === 'error' && (
                    <div className="py-2 text-xs text-text-secondary">
                      {discoveryError ||
                        'Product discovery is temporarily unavailable. You can continue entering details manually below.'}
                    </div>
                  )}
                </div>
              )}

            {/* Category & Brand */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  className="block text-[13px] font-medium text-text-primary mb-1.5"
                  htmlFor="category"
                >
                  Category *
                </label>
                <select
                  id="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProductCategory)}
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-card disabled:opacity-60 text-text-primary"
                >
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  className="block text-[13px] font-medium text-text-primary mb-1.5"
                  htmlFor="brand"
                >
                  Brand (Optional)
                </label>
                <input
                  id="brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. CeraVe, Dove, Oral-B"
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:text-text-muted/70"
                />
              </div>
            </div>
          </div>

          {/* GROUP 2: SIZE & SPECIFICATIONS */}
          <div className="space-y-4 pt-2">
            <h3 className="text-xs font-medium text-text-muted pb-2 border-b border-surface-border-subtle">
              Volume / size specifications
            </h3>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label
                  className="block text-[13px] font-medium text-text-primary mb-1.5"
                  htmlFor="size"
                >
                  Size / Volume (Optional)
                </label>
                <input
                  id="size"
                  type="number"
                  min="0.01"
                  step="any"
                  value={sizeValue}
                  onChange={(e) => setSizeValue(e.target.value)}
                  placeholder="e.g. 236"
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:font-sans placeholder:text-text-muted/70"
                />
              </div>

              <div>
                <label
                  className="block text-[13px] font-medium text-text-primary mb-1.5"
                  htmlFor="unit"
                >
                  Unit
                </label>
                <select
                  id="unit"
                  value={sizeUnit}
                  onChange={(e) => setSizeUnit(e.target.value as SizeUnit)}
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-card disabled:opacity-60 text-text-primary"
                >
                  <option value="ml">ml</option>
                  <option value="g">g</option>
                  <option value="count">count</option>
                </select>
              </div>
            </div>
          </div>

          {/* GROUP 3: PURCHASE & USAGE LIFECYCLE */}
          <div className="space-y-4 pt-2">
            <h3 className="text-xs font-medium text-text-muted pb-2 border-b border-surface-border-subtle">
              Purchase & initial usage
            </h3>

            {/* Purchase Price */}
            <div>
              <label
                className="block text-[13px] font-medium text-text-primary mb-1.5"
                htmlFor="price"
              >
                Purchase Price (BDT ৳) *
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm font-mono">
                  ৳
                </span>
                <input
                  id="price"
                  type="number"
                  required
                  min="0"
                  step="any"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="1250"
                  disabled={submitting}
                  className="w-full h-10 pl-8 pr-3 rounded-lg border border-surface-border text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:font-sans placeholder:text-text-muted/70"
                />
              </div>
            </div>

            {/* Purchase Date & Usage Option */}
            <div className="space-y-4">
              <div>
                <label
                  className="block text-[13px] font-medium text-text-primary mb-1.5"
                  htmlFor="purchase-date"
                >
                  Purchase Date *
                </label>
                <input
                  id="purchase-date"
                  type="date"
                  required
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-card disabled:opacity-60 text-text-primary"
                />
              </div>

              {/* Store / Vendor */}
              <div>
                <label
                  className="block text-[13px] font-medium text-text-primary mb-1.5"
                  htmlFor="store-vendor"
                >
                  Store / Vendor
                </label>
                <input
                  id="store-vendor"
                  type="text"
                  value={storeVendor}
                  onChange={(e) => setStoreVendor(e.target.value)}
                  placeholder="e.g. Shajgoj, Daraz, local pharmacy"
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:text-text-muted/70"
                />
                <p className="text-xs text-text-muted mt-1">
                  Optional — where you bought this purchase.
                </p>
              </div>

              {selectedProduct && (
                <div>
                  <label
                    className="block text-[13px] font-medium text-text-primary mb-1.5"
                    htmlFor="purchase-size-value"
                  >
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
                      className="flex-1 h-10 px-3 rounded-lg border border-surface-border text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:font-sans placeholder:text-text-muted/70"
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
              )}

              {/* "When will you start using it?" Options */}
              <div>
                <label className="block text-[13px] font-medium text-text-primary mb-2">
                  When will you start using it?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setUsageOption('start_today')}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      usageOption === 'start_today'
                        ? 'border-brand-primary bg-status-healthy-bg/50'
                        : 'border-surface-border hover:bg-surface-bg bg-surface-card'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center ${usageOption === 'start_today' ? 'bg-brand-primary' : 'border border-surface-border'}`}>
                        {usageOption === 'start_today' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <span className="text-xs font-medium text-text-primary">Start using today</span>
                    </div>
                    <p className="text-xs text-text-secondary pl-5 leading-relaxed">
                      Opens this bottle immediately and starts tracking its daily lifespan.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUsageOption('keep_unopened')}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      usageOption === 'keep_unopened'
                        ? 'border-brand-primary bg-status-healthy-bg/50'
                        : 'border-surface-border hover:bg-surface-bg bg-surface-card'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center ${usageOption === 'keep_unopened' ? 'bg-brand-primary' : 'border border-surface-border'}`}>
                        {usageOption === 'keep_unopened' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <span className="text-xs font-medium text-text-primary">Keep unopened</span>
                    </div>
                    <p className="text-xs text-text-secondary pl-5 leading-relaxed">
                      Stores as backup inventory without activating a usage period.
                    </p>
                  </button>
                </div>
              </div>

              {/* Conditional Opened Date Input vs Unopened Notice */}
              {usageOption === 'start_today' ? (
                <div>
                  <label
                    className="block text-[13px] font-medium text-text-primary mb-1.5"
                    htmlFor="opened-date"
                  >
                    Opened / Start Using *
                  </label>
                  <input
                    id="opened-date"
                    type="date"
                    required
                    value={openedDate}
                    onChange={(e) => setOpenedDate(e.target.value)}
                    disabled={submitting}
                    className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-card disabled:opacity-60 text-text-primary"
                  />
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-surface-bg border border-surface-border text-xs text-text-secondary flex items-start gap-2.5">
                  <Archive size={16} strokeWidth={1.5} className="text-text-muted shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-relaxed">
                    This purchase will be saved as unopened. You can activate it anytime from the Product Detail page when you are ready to open it.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-4 border-t border-surface-border-subtle">
            <button
              type="submit"
              disabled={submitting}
              className="btn-press w-full h-11 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-medium transition-colors disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Saving Essential...</span>
                </span>
              ) : usageOption === 'keep_unopened' ? (
                <span>Save Unopened Purchase</span>
              ) : selectedProduct ? (
                <span>Log Repeat Purchase</span>
              ) : (
                <span>Start Tracking Essential</span>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Native Camera Barcode Scanner Modal (Lazy Loaded) */}
      {isScannerModalOpen && (
        <Suspense fallback={null}>
          <BarcodeScannerModal
            isOpen={isScannerModalOpen}
            onClose={() => setIsScannerModalOpen(false)}
            onDetected={handleBarcodeScanned}
          />
        </Suspense>
      )}
    </div>
  );
};
