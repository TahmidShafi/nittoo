// ==============================================================================
// Nittoo Finish Usage Modal
// Confirmation dialog with finished date selection for completing an active essential
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/dataSource';
import { getTodayLocal, formatDisplayDate } from '../lib/dateUtils';
import { calculateCurrentDaysUsed } from '../lib/prediction';
import { ModalShell } from './ModalShell';
import type { ProductWithDetails } from '../types';

export interface FinishUsageSummary {
  productName: string;
  daysUsed: number;
}

interface FinishUsageModalProps {
  product: ProductWithDetails | null;
  isOpen: boolean;
  onClose: () => void;
  onFinished: (summary: FinishUsageSummary) => void;
}

export const FinishUsageModal: React.FC<FinishUsageModalProps> = ({
  product,
  isOpen,
  onClose,
  onFinished,
}) => {
  const { user } = useAuth();
  const today = getTodayLocal();

  const [finishedDate, setFinishedDate] = useState(today);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastProductRef = useRef<ProductWithDetails | null>(null);

  if (product && product.active_usage) {
    lastProductRef.current = product;
  }

  useEffect(() => {
    if (isOpen) {
      setFinishedDate(today);
      setError(null);
    }
  }, [isOpen, today]);

  const effectiveProduct = product && product.active_usage ? product : lastProductRef.current;
  const open = isOpen && !!product && !!product.active_usage;

  if (!effectiveProduct || !effectiveProduct.active_usage) {
    return null;
  }

  const activeUsage = effectiveProduct.active_usage;
  const daysUsed = calculateCurrentDaysUsed(activeUsage.opened_date, finishedDate);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    if (finishedDate < activeUsage.opened_date) {
      setError('Finished date cannot be earlier than the opened date.');
      return;
    }

    setSubmitting(true);
    try {
      await db.finishUsagePeriod(user.id, activeUsage.id, finishedDate);
      onFinished({ productName: effectiveProduct.name, daysUsed });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to finish usage period';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell isOpen={open} onClose={onClose} ariaLabel={`Mark ${effectiveProduct.name} Finished`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-normal text-text-muted block mb-1">
              Mark Essential Finished
            </span>
            <h3 className="text-lg font-medium text-text-primary">
              {effectiveProduct.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-subtle transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-status-critical-bg border border-status-critical-border text-status-critical-text text-xs font-normal flex items-start gap-2 animate-page-in">
            <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span className="flex-1 leading-relaxed">{error}</span>
          </div>
        )}

        <div className="bg-surface-bg rounded-xl p-4 border border-surface-border-subtle space-y-2 text-xs">
          <div className="flex justify-between items-center">
            <span className="text-text-secondary">Opened date</span>
            <span className="font-mono font-medium tabular-nums text-text-primary">
              {formatDisplayDate(activeUsage.opened_date)}
            </span>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-surface-border-subtle">
            <span className="text-text-secondary">Calculated cycle duration</span>
            <span className="font-mono font-medium tabular-nums text-brand-primary text-sm">
              {daysUsed} day{daysUsed === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4">
          <div>
            <label
              htmlFor="finished-date-input"
              className="block text-[13px] font-medium text-text-primary mb-1.5"
            >
              Finish date (when container was finished)
            </label>
            <input
              id="finished-date-input"
              type="date"
              required
              min={activeUsage.opened_date}
              value={finishedDate}
              onChange={(e) => setFinishedDate(e.target.value)}
              disabled={submitting}
              className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-card disabled:opacity-60"
            />
          </div>

          <p className="text-xs text-text-muted leading-relaxed">
            Completing this usage period stores its duration in your history and refines your average lifespan calculation for future bottles.
          </p>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn-press h-9 px-4 rounded-lg border border-surface-border bg-surface-card hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-press h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-medium transition-colors disabled:opacity-60 flex items-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <span className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Finishing...</span>
                </span>
              ) : (
                'Confirm & Finish Bottle'
              )}
            </button>
          </div>
        </form>
    </ModalShell>
  );
};
