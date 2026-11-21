// ==============================================================================
// Nittoo Reset Password Page
// Sets new password for recovery session
// ==============================================================================

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Check } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { NittooLogo } from '../components/NittooLogo';

export const ResetPasswordPage: React.FC = () => {
  usePageMeta({
    title: 'Set New Password',
    description: 'Set a new password for your Nittoo account.',
    noindex: true,
  });

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { resetPassword } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setSubmitting(true);
    try {
      await resetPassword(newPassword);
      setSuccess(true);
      setTimeout(() => {
        navigate('/login');
      }, 2000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update password';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between items-center px-4 sm:px-6 py-8 sm:py-12 bg-surface-bg text-text-primary">
      <div className="w-full max-w-md my-auto flex flex-col items-center">
        {/* Brand Header */}
        <div className="text-center mb-8 flex flex-col items-center">
          <NittooLogo variant="horizontal" size="xl" showTagline={true} />
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-text-primary mt-5">
            Set new password
          </h1>
          <p className="text-[13px] sm:text-sm text-text-secondary mt-1.5 max-w-xs">
            Choose a strong password with at least 6 characters for your Nittoo account.
          </p>
        </div>

        {/* Card Container */}
        <div className="w-full bg-surface-card border border-surface-border rounded-2xl p-6 sm:p-8 shadow-[0_1px_2px_rgba(26,29,26,0.04)]">
          {error && (
            <div className="mb-5 p-3 rounded-lg bg-status-critical-bg border border-status-critical-border text-status-critical-text text-xs font-normal flex items-start gap-2 animate-page-in">
              <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span className="flex-1 leading-relaxed">{error}</span>
            </div>
          )}

          {success ? (
            <div className="p-6 rounded-xl bg-status-healthy-bg border border-status-healthy-border text-center space-y-3 animate-page-in">
              <div className="w-9 h-9 rounded-lg bg-brand-primary text-white flex items-center justify-center mx-auto">
                <Check size={18} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-brand-primary">Password updated successfully</p>
              <p className="text-xs text-text-secondary leading-relaxed">
                Redirecting you to the sign-in page...
              </p>
              <div className="pt-2">
                <Link to="/login" className="btn-press inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline">
                  <span>Go to Sign In now</span>
                  <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="reset-new-password">
                  New Password (min. 6 characters)
                </label>
                <input
                  id="reset-new-password"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:text-text-muted/70"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="reset-confirm-password">
                  Confirm New Password
                </label>
                <input
                  id="reset-confirm-password"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:text-text-muted/70"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-press w-full h-11 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-medium transition-colors disabled:opacity-60 flex items-center justify-center gap-2 mt-2 cursor-pointer"
              >
                {submitting ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Updating password...</span>
                  </span>
                ) : (
                  <span>Update Password</span>
                )}
              </button>
            </form>
          )}
        </div>
      </div>

      <footer className="py-4 text-center text-xs text-text-muted">
        Nittoo — Know What Lasts
      </footer>
    </div>
  );
};
