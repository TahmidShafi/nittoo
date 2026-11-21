// ==============================================================================
// Nittoo Change Password Modal
// Dedicated, accessible dialog for updating account password
// Enforces provider minimums (6+ chars), confirmation match, and deliberate UX
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ModalShell } from './ModalShell';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { updatePassword } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNewPassword('');
      setConfirmPassword('');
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!newPassword || newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await updatePassword(newPassword);
      onSuccess('Password updated.');
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Couldn't update your password.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const isPasswordTooShort = newPassword.length > 0 && newPassword.length < 6;
  const isMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      ariaLabelledBy="change-password-title"
    >
        <div>
          <span className="text-xs font-medium text-brand-primary block mb-1">
            Account security
          </span>
          <h2 id="change-password-title" className="text-lg font-medium text-text-primary">
            Change Password
          </h2>
          <p className="text-xs text-text-secondary mt-1 leading-relaxed">
            Keep your account secure with a strong password of at least 6 characters.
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
          {/* New Password Input */}
          <div>
            <label htmlFor="new-password" className="block text-[13px] font-medium text-text-primary mb-1.5">
              New password
            </label>
            <input
              id="new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
              required
              disabled={submitting}
              className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-primary/15 focus:border-brand-primary bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60"
            />
            {isPasswordTooShort && (
              <p className="text-xs text-status-attention-text mt-1">
                Password must be at least 6 characters.
              </p>
            )}
          </div>

          {/* Confirm Password Input */}
          <div>
            <label htmlFor="confirm-password" className="block text-[13px] font-medium text-text-primary mb-1.5">
              Confirm password
            </label>
            <input
              id="confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
              required
              disabled={submitting}
              className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-primary/15 focus:border-brand-primary bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60"
            />
            {isMismatch && (
              <p className="text-xs text-status-critical-text mt-1">
                Passwords do not match.
              </p>
            )}
          </div>

          {/* Action Buttons */}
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
              {submitting ? 'Updating...' : 'Change Password'}
            </button>
          </div>
        </form>
    </ModalShell>
  );
};
