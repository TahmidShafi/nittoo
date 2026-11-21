// ==============================================================================
// Nittoo Edit Completed Historical Cycle Modal (Stage 17)
// Allows non-destructive correction of opened and finished dates for completed cycles.
// Strictly prevents changing product, purchase, user, or status.
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/dataSource';
import { ModalShell } from './ModalShell';
import { getTodayLocal } from '../lib/dateUtils';
import type { UsagePeriod } from '../types';

export interface EditCompletedCycleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  productName: string;
  cycle: UsagePeriod | null;
  cycleNumber?: number;
}

export const EditCompletedCycleModal: React.FC<EditCompletedCycleModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  productName,
  cycle,
  cycleNumber,
}) => {
  const { user } = useAuth();
  const today = getTodayLocal();

  const [openedDate, setOpenedDate] = useState('');
  const [finishedDate, setFinishedDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && cycle) {
      setOpenedDate(cycle.opened_date || '');
      setFinishedDate(cycle.finished_date || '');
      setError(null);
      setSubmitting(false);
    }
  }, [isOpen, cycle]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!cycle) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    // 1. Required fields
    if (!openedDate || !openedDate.trim()) {
      setError('Opened date is required.');
      return;
    }
    if (!finishedDate || !finishedDate.trim()) {
      setError('Finished date is required.');
      return;
    }

    // 2. Future date guards
    if (openedDate > today) {
      setError('Opened date cannot be in the future.');
      return;
    }
    if (finishedDate > today) {
      setError('Finished date cannot be in the future.');
      return;
    }

    // 3. Chronological validity
    if (finishedDate < openedDate) {
      setError('Finished date cannot be earlier than opened date.');
      return;
    }

    setSubmitting(true);
    try {
      await db.updateUsagePeriod(user.id, cycle.id, {
        opened_date: openedDate,
        finished_date: finishedDate,
      });
      onSaved();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update completed cycle';
      setError(msg);
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      ariaLabelledBy="edit-cycle-title"
    >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-mono tabular-nums text-text-muted block mb-1">
              {cycleNumber ? `Cycle #${cycleNumber}` : 'Historical Cycle'}
            </span>
            <h2 id="edit-cycle-title" className="text-lg font-medium text-text-primary">
              Edit Completed Cycle
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">{productName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="text-text-muted hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-subtle transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3 rounded-lg bg-status-critical-bg border border-status-critical-border text-status-critical-text text-xs font-normal flex items-start gap-2 animate-page-in">
            <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span className="flex-1 leading-relaxed">{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-opened-date" className="block text-xs font-medium text-text-primary mb-1.5">
                Opened Date
              </label>
              <input
                id="edit-opened-date"
                type="date"
                max={today}
                value={openedDate}
                onChange={(e) => setOpenedDate(e.target.value)}
                disabled={submitting}
                className="w-full h-10 px-3 text-xs rounded-lg border border-surface-border bg-surface-card text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/15 focus:border-brand-primary"
                required
              />
            </div>
            <div>
              <label htmlFor="edit-finished-date" className="block text-xs font-medium text-text-primary mb-1.5">
                Finished Date
              </label>
              <input
                id="edit-finished-date"
                type="date"
                min={openedDate || undefined}
                max={today}
                value={finishedDate}
                onChange={(e) => setFinishedDate(e.target.value)}
                disabled={submitting}
                className="w-full h-10 px-3 text-xs rounded-lg border border-surface-border bg-surface-card text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/15 focus:border-brand-primary"
                required
              />
            </div>
          </div>

          <p className="text-xs text-text-secondary leading-relaxed bg-surface-bg border border-surface-border-subtle rounded-xl p-3">
            Correct the dates if you recorded this cycle incorrectly. Related insights will update automatically.
          </p>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn-press h-9 px-4 text-xs font-medium text-text-primary bg-surface-card border border-surface-border hover:bg-surface-subtle rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-press h-9 px-4 text-xs font-medium text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Saving Changes...' : 'Save Changes'}
            </button>
          </div>
        </form>
    </ModalShell>
  );
};
