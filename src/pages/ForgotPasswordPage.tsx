// ==============================================================================
// Nittoo Forgot Password Page
// Dispatches recovery link via requestPasswordReset
// ==============================================================================

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Check } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { NittooLogo } from '../components/NittooLogo';

export const ForgotPasswordPage: React.FC = () => {
  usePageMeta({
    title: 'Reset Password',
    description: 'Request a secure password reset link for your Nittoo account.',
    noindex: false,
    canonicalPath: '/forgot-password',
  });

  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { requestPasswordReset } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await requestPasswordReset(email);
      setSubmitted(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to request password reset';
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
            Reset your password
          </h1>
          <p className="text-[13px] sm:text-sm text-text-secondary mt-1.5 max-w-xs">
            Enter your email address and we'll send you a secure recovery link.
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

          {submitted ? (
            <div className="p-6 rounded-xl bg-status-healthy-bg border border-status-healthy-border text-center space-y-3 animate-page-in">
              <div className="w-9 h-9 rounded-lg bg-brand-primary text-white flex items-center justify-center mx-auto">
                <Check size={18} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-brand-primary">Check your inbox</p>
              <p className="text-xs text-text-secondary leading-relaxed">
                If an account exists for <strong className="font-medium text-text-primary">{email}</strong>, a recovery link has been dispatched. Check your inbox and spam folder.
              </p>
              <div className="pt-2">
                <Link to="/login" className="btn-press inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline">
                  <span>Return to Sign In</span>
                  <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="recovery-email">
                  Email address
                </label>
                <input
                  id="recovery-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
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
                    <span>Sending link...</span>
                  </span>
                ) : (
                  <span>Send Reset Link</span>
                )}
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-surface-border-subtle text-center text-xs text-text-secondary">
            Remember your password?{' '}
            <Link to="/login" className="text-brand-primary font-medium hover:underline">
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>

      <footer className="py-4 text-center text-xs text-text-muted">
        Nittoo — Know What Lasts
      </footer>
    </div>
  );
};
