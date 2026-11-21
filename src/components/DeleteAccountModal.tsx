// ==============================================================================
// Nittoo Delete Account Modal
// High-friction destructive confirmation dialog for permanently purging account data
// Requires deliberate confirmation, accessible focus, and clear permanent warnings
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ModalShell } from './ModalShell';
import { useNavigate } from 'react-router-dom';

interface DeleteAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DeleteAccountModal: React.FC<DeleteAccountModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { deleteAccount } = useAuth();
  const navigate = useNavigate();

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

  const handleDelete = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await deleteAccount();
      navigate('/login', {
        replace: true,
        state: { message: 'Your account and all associated data have been permanently deleted.' },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Couldn't delete account. Please try again.";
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
      ariaLabelledBy="delete-account-title"
      panelClassName="w-full max-w-md bg-surface-card rounded-2xl border border-status-critical-border shadow-[0_8px_24px_rgba(26,29,26,0.08)] p-6 space-y-5"
    >
        <div className="space-y-1.5">
          <div className="w-10 h-10 rounded-lg bg-status-critical-bg text-status-critical-text border border-status-critical-border flex items-center justify-center">
            <AlertTriangle size={18} strokeWidth={1.5} aria-hidden="true" />
          </div>
          <span className="text-xs font-medium text-status-critical-text block pt-1">
            Permanent action
          </span>
          <h2 id="delete-account-title" className="text-lg font-medium text-text-primary">
            Delete your account?
          </h2>
          <p className="text-xs text-text-secondary leading-relaxed pt-1">
            This permanently removes your account, products, purchases, inventory, and usage history. This cannot be undone.
          </p>
        </div>

        {error && (
          <div
            className="p-3 rounded-lg bg-status-critical-bg border border-status-critical-border text-xs text-status-critical-text font-normal flex items-start gap-2"
            role="alert"
          >
            <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="pt-3 border-t border-surface-border-subtle flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="btn-press h-9 px-4 rounded-lg border border-surface-border bg-surface-card hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={submitting}
            className="btn-press h-9 px-4 rounded-lg bg-status-critical-text hover:bg-status-critical-fill text-white text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            {submitting ? 'Deleting Account...' : 'Delete Account'}
          </button>
        </div>
    </ModalShell>
  );
};
