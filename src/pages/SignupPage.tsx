// ==============================================================================
// Nittoo Signup Page
// User Registration, Validation, Error Handling, and Session Creation
// Clean, confident onboarding layout with official brand logo
// ==============================================================================

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Check } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { NittooLogo } from '../components/NittooLogo';

export const SignupPage: React.FC = () => {
  usePageMeta({
    title: 'Create Account',
    description: 'Create a Nittoo account to start tracking how long your everyday essentials last and predict when you will run out.',
    noindex: false,
    canonicalPath: '/signup',
  });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [emailSentNotice, setEmailSentNotice] = useState(false);

  const { signUp } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUp(email, password);
      if (result?.requiresEmailConfirmation) {
        setEmailSentNotice(true);
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      if (msg.toLowerCase().includes('confirm') || msg.toLowerCase().includes('check your email')) {
        setEmailSentNotice(true);
      } else {
        setError(msg);
      }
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
            Create your account
          </h1>
          <p className="text-[13px] sm:text-sm text-text-secondary mt-1.5 max-w-xs">
            Start tracking how long your essentials last and plan future spending.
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

          {emailSentNotice ? (
            <div className="p-6 rounded-xl bg-status-healthy-bg border border-status-healthy-border text-center space-y-3 animate-page-in">
              <div className="w-9 h-9 rounded-lg bg-brand-primary text-white flex items-center justify-center mx-auto">
                <Check size={18} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-brand-primary">Confirmation email dispatched</p>
              <p className="text-xs text-text-secondary leading-relaxed">
                Please check your inbox at <strong className="font-medium text-text-primary">{email}</strong> to verify your account before logging in.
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
                <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="signup-email">
                  Email address
                </label>
                <input
                  id="signup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:text-text-muted/70"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="signup-password">
                  Password (min. 6 characters)
                </label>
                <input
                  id="signup-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:text-text-muted/70"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="confirm-password">
                  Confirm Password
                </label>
                <input
                  id="confirm-password"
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
                    <span>Creating account...</span>
                  </span>
                ) : (
                  <span>Create Account</span>
                )}
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-surface-border-subtle text-center text-xs text-text-secondary">
            Already have an account?{' '}
            <Link to="/login" className="text-brand-primary font-medium hover:underline">
              Sign In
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
