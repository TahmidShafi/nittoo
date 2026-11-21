// ==============================================================================
// Nittoo Change Email Modal
// Focused, accessible dialog for requesting an account email change
// Follows strict validation, quiet tone, and clear confirmation messaging
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ModalShell } from './ModalShell';

interface ChangeEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ChangeEmailModal: React.FC<ChangeEmailModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { user, updateEmail } = useAuth();

  const [newEmail, setNewEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNewEmail('');
      setConfirmEmail('');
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

  const currentEmail = user?.email || '—';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedNew = newEmail.trim();
    const trimmedConfirm = confirmEmail.trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmedNew || !emailRegex.test(trimmedNew)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (trimmedNew.toLowerCase() === currentEmail.toLowerCase()) {
      setError('New email must be different from your current email.');
      return;
    }

    if (trimmedNew.toLowerCase() !== trimmedConfirm.toLowerCase()) {
      setError('Email addresses do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await updateEmail(trimmedNew);
      onSuccess(result.message || 'Check your new email to confirm the change.');
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Couldn't update your email.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      ariaLabelledBy="change-email-title"
    >
        <div>
          <span className="text-xs font-medium text-brand-primary block mb-1">
            Account security
          </span>
          <h2 id="change-email-title" className="text-lg font-medium text-text-primary">
            Change Email
          </h2>
          <p className="text-xs text-text-secondary mt-1 leading-relaxed">
            Update the email address associated with your personal Nittoo account.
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Current Email Display */}
          <div>
            <label className="block text-xs font-medium text-text-muted mb-1.5">
              Current email
            </label>
            <div className="h-10 px-3 flex items-center rounded-lg bg-surface-bg border border-surface-border text-xs font-mono text-text-secondary select-all">
              {currentEmail}
            </div>
          </div>

          {/* New Email Input */}
          <div>
            <label htmlFor="new-email" className="block text-[13px] font-medium text-text-primary mb-1.5">
              New email
            </label>
            <input
              id="new-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="email"
              required
              disabled={submitting}
              className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-primary/15 focus:border-brand-primary bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60"
            />
          </div>

          {/* Confirm New Email Input */}
          <div>
            <label htmlFor="confirm-email" className="block text-[13px] font-medium text-text-primary mb-1.5">
              Confirm new email
            </label>
            <input
              id="confirm-email"
              type="email"
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="email"
              required
              disabled={submitting}
              className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-primary/15 focus:border-brand-primary bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60"
            />
          </div>

          {/* Dialog Action Buttons */}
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
              type="submit"
              disabled={submitting}
              className="btn-press h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              {submitting ? 'Updating...' : 'Change Email'}
            </button>
          </div>
        </form>
    </ModalShell>
  );
};
