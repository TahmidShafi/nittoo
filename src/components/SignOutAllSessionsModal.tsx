// ==============================================================================
// Nittoo Sign Out All Sessions Modal
// Confirmation dialog for signing out globally across all devices
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ModalShell } from './ModalShell';
import { useNavigate } from 'react-router-dom';

interface SignOutAllSessionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SignOutAllSessionsModal: React.FC<SignOutAllSessionsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { signOutAllSessions } = useAuth();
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

  const handleSignOutAll = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await signOutAllSessions();
      navigate('/login', {
        replace: true,
        state: { message: 'You have been signed out of all active sessions.' },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Couldn't sign out of sessions. Please try again.";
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
      ariaLabelledBy="sign-out-all-title"
    >
        <div>
          <span className="text-xs font-medium text-text-muted block mb-1">
            Session security
          </span>
          <h2 id="sign-out-all-title" className="text-lg font-medium text-text-primary">
            Sign out of all sessions?
          </h2>
          <p className="text-xs text-text-secondary mt-1 leading-relaxed">
            This will sign out your account across all browsers and devices. You will need to sign back in with your credentials to access your tracker.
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
            onClick={handleSignOutAll}
            disabled={submitting}
            className="btn-press h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            {submitting ? 'Signing out...' : 'Sign out all sessions'}
          </button>
        </div>
    </ModalShell>
  );
};
