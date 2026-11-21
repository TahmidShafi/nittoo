// ==============================================================================
// Nittoo Delete Completed Historical Cycle Modal (Stage 17)
// Confirms removal of a historical finished usage cycle without deleting the purchase.
// Reassures the user that the purchase record remains preserved.
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/dataSource';
import { ModalShell } from './ModalShell';
import { formatDisplayDate } from '../lib/dateUtils';
import type { UsagePeriod } from '../types';

export interface DeleteCompletedCycleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDeleted: () => void;
  productName: string;
  cycle: UsagePeriod | null;
  cycleNumber?: number;
  durationDays?: number;
}

export const DeleteCompletedCycleModal: React.FC<DeleteCompletedCycleModalProps> = ({
  isOpen,
  onClose,
  onDeleted,
  productName,
  cycle,
  cycleNumber,
  durationDays,
}) => {
  const { user } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSubmitting(false);
    }
  }, [isOpen]);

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

  const handleDelete = async () => {
    if (!user) return;
    setSubmitting(true);
    setError(null);

    try {
      await db.deleteUsagePeriod(user.id, cycle.id);
      onDeleted();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete usage cycle';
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
      ariaLabelledBy="delete-cycle-title"
    >
        <div className="space-y-1.5">
          <div className="w-10 h-10 rounded-lg bg-status-attention-bg text-status-attention-text border border-status-attention-border flex items-center justify-center">
            <AlertTriangle size={18} strokeWidth={1.5} aria-hidden="true" />
          </div>
          <span className="text-xs font-mono tabular-nums text-text-muted block pt-1">
            {cycleNumber ? `Cycle #${cycleNumber}` : 'Historical Cycle'}
          </span>
          <h2 id="delete-cycle-title" className="text-lg font-medium text-text-primary">
            Delete completed cycle?
          </h2>
          <p className="text-xs font-medium text-text-secondary">{productName}</p>
        </div>

        <p className="text-xs text-text-secondary leading-relaxed">
          This removes this historical usage record and its contribution to Nittoo's learning calculations.
        </p>

        {/* Cycle details recap */}
        <div className="bg-surface-bg rounded-xl p-4 border border-surface-border-subtle space-y-2 text-xs text-text-secondary">
          <div className="flex justify-between">
            <span className="text-text-muted">Recorded span</span>
            <span className="font-mono font-medium tabular-nums text-text-primary">
              {formatDisplayDate(cycle.opened_date)} → {formatDisplayDate(cycle.finished_date || '')}
            </span>
          </div>
          {durationDays !== undefined && (
            <div className="flex justify-between">
              <span className="text-text-muted">Duration</span>
              <span className="font-mono font-medium tabular-nums text-text-primary">{durationDays} days</span>
            </div>
          )}
          <div className="pt-2 mt-1 border-t border-surface-border-subtle text-xs text-text-muted">
            Note: The associated purchase record will remain preserved in your inventory.
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-status-critical-bg border border-status-critical-border text-status-critical-text text-xs font-normal flex items-start gap-2 animate-page-in">
            <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span className="flex-1 leading-relaxed">{error}</span>
          </div>
        )}

        {/* Actions */}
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
            type="button"
            onClick={handleDelete}
            disabled={submitting}
            className="btn-press h-9 px-4 text-xs font-medium text-white bg-status-critical-text hover:bg-status-critical-fill rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Deleting Cycle...' : 'Delete Cycle'}
          </button>
        </div>
    </ModalShell>
  );
};
