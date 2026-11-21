// ==============================================================================
// Nittoo Login Page
// Email/Password, Magic Link, Demo Account Helper, and Deep-Link Redirection
// Premium, calm authentication composition with official brand logo
// ==============================================================================

import React, { lazy, Suspense, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AlertCircle, ArrowRight, Check, Zap } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { isMockMode } from '../lib/dataSource';
import { DEMO_PRODUCT_COUNT } from '../lib/demo/seed';
import { NittooLogo } from '../components/NittooLogo';

const DemoProductPreview = lazy(() => import('../components/DemoProductPreview'));

export const LoginPage: React.FC = () => {
  usePageMeta({
    title: 'Sign In',
    description: 'Sign in to Nittoo to track your personal essentials, lifespans, and true daily costs.',
    noindex: false,
    canonicalPath: '/login',
  });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isMagicLink, setIsMagicLink] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { signIn, sendMagicLink, enterDemoMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Determine post-login redirect path
  const fromLocation = (location.state as { from?: { pathname: string; search?: string } })?.from;
  const redirectPath = fromLocation
    ? `${fromLocation.pathname}${fromLocation.search ?? ''}`
    : '/dashboard';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (isMagicLink) {
        await sendMagicLink(email);
        setMagicLinkSent(true);
      } else {
        await signIn(email, password);
        navigate(redirectPath, { replace: true });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to sign in';
      if (msg.toLowerCase().includes('email not confirmed')) {
        setError('Email not confirmed. Please check your inbox and verify your email before logging in.');
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signIn('demo-user@nittoo.local', 'demo1234');
      navigate(redirectPath, { replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Demo sign in failed';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTryDemo = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await enterDemoMode();
      navigate('/dashboard', { replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to start demo mode';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between items-center px-4 sm:px-6 py-8 sm:py-12 bg-surface-bg text-text-primary">
      {/* Main Content: Mobile-first single column, balanced 2-column split on desktop */}
      <div className="w-full max-w-md lg:max-w-5xl my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Hero & Value Proposition */}
        <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left space-y-6">
          <NittooLogo variant="horizontal" size="xl" showTagline={true} />

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-medium tracking-[-0.025em] text-text-primary leading-[1.1]">
              Track what you use. Know what it costs.
            </h1>
            <p className="text-sm sm:text-[15px] text-text-secondary max-w-lg leading-relaxed">
              Follow everyday essentials from purchase to finish to see how long each container lasts, what it costs per day, and when to restock.
            </p>
          </div>

          {/* Primary Action: Try the Demo */}
          <div className="w-full sm:w-auto flex flex-col items-center lg:items-start gap-3">
            <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center gap-4">
              <button
                type="button"
                onClick={handleTryDemo}
                disabled={submitting}
                className="btn-press w-full sm:w-auto h-11 px-5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-medium transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Try the demo</span>
                <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <span className="text-xs font-normal text-text-muted font-mono tabular-nums">
                No sign-up needed · {DEMO_PRODUCT_COUNT} sample products
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const emailInput = document.getElementById('login-email');
                if (emailInput) {
                  const prefersReduced =
                    typeof window !== 'undefined' &&
                    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                  emailInput.scrollIntoView({
                    behavior: prefersReduced ? 'auto' : 'smooth',
                    block: 'center',
                  });
                  emailInput.focus();
                }
              }}
              className="lg:hidden text-xs text-text-secondary hover:text-text-primary cursor-pointer transition-colors"
            >
              Already have an account?{' '}
              <span className="font-medium text-brand-primary underline">Sign in</span>
            </button>
          </div>

          {/* 3 Short Feature Highlights (quiet typographic strip, no nested boxes) */}
          <div className="w-full border-t border-surface-border pt-5 grid grid-cols-1 sm:grid-cols-3 gap-5 text-left">
            <div className="space-y-1">
              <p className="text-sm font-medium text-text-primary">Run-out forecasts</p>
              <p className="text-[13px] text-text-secondary leading-relaxed">
                Estimates remaining days and a run-out window from completed cycles.
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-text-primary">True daily cost</p>
              <p className="text-[13px] text-text-secondary leading-relaxed">
                Turns purchase prices into a clear cost per day and monthly run rate.
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-text-primary">Backup inventory</p>
              <p className="text-[13px] text-text-secondary leading-relaxed">
                Tracks unopened stock separately from what you are using right now.
              </p>
            </div>
          </div>

          {/* Lazy-loaded non-interactive ProductCard preview using real DEMO_SEED data */}
          <div className="w-full text-left">
            <Suspense
              fallback={
                <div className="h-56 skeleton-shimmer rounded-2xl border border-surface-border" />
              }
            >
              <DemoProductPreview />
            </Suspense>
          </div>
        </div>

        {/* Sign-In Card Container */}
        <div className="lg:col-span-5 w-full bg-surface-card border border-surface-border rounded-2xl p-6 sm:p-8 shadow-[0_1px_2px_rgba(26,29,26,0.04)]">
          <div className="mb-5">
            <h2 className="text-lg font-medium text-text-primary">
              Sign in to your account
            </h2>
            <p className="text-[13px] text-text-secondary mt-1">
              Access your personal essentials across devices.
            </p>
          </div>
          {/* Error Alert */}
          {error && (
            <div className="mb-5 p-3 rounded-lg bg-status-critical-bg border border-status-critical-border text-status-critical-text text-xs font-normal flex items-start gap-2 animate-page-in">
              <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span className="flex-1 leading-relaxed">{error}</span>
            </div>
          )}

          {/* Magic Link Sent Alert */}
          {magicLinkSent ? (
            <div className="p-6 rounded-xl bg-status-healthy-bg border border-status-healthy-border text-center space-y-3 animate-page-in">
              <div className="w-9 h-9 rounded-lg bg-brand-primary text-white flex items-center justify-center mx-auto">
                <Check size={18} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-brand-primary">Magic link dispatched</p>
              <p className="text-xs text-text-secondary leading-relaxed">
                We sent a secure login link to <strong className="font-medium text-text-primary">{email}</strong>. Check your inbox to sign in instantly.
              </p>
              <button
                type="button"
                onClick={() => {
                  setMagicLinkSent(false);
                  setIsMagicLink(false);
                }}
                className="btn-press mt-2 text-xs font-medium text-brand-primary hover:underline cursor-pointer"
              >
                Back to email & password
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Mode Selector (Password vs Magic Link) — nested radius: 10px outer, 4px pad, 6px inner */}
              <div className="flex p-1 bg-surface-subtle rounded-[10px] mb-4 text-xs font-medium text-text-secondary">
                <button
                  type="button"
                  onClick={() => setIsMagicLink(false)}
                  className={`flex-1 h-8 rounded-[6px] transition-colors cursor-pointer ${
                    !isMagicLink
                      ? 'bg-surface-card text-text-primary shadow-[0_1px_2px_rgba(26,29,26,0.06)]'
                      : 'hover:text-text-primary'
                  }`}
                >
                  Password
                </button>
                <button
                  type="button"
                  onClick={() => setIsMagicLink(true)}
                  className={`flex-1 h-8 rounded-[6px] transition-colors cursor-pointer ${
                    isMagicLink
                      ? 'bg-surface-card text-text-primary shadow-[0_1px_2px_rgba(26,29,26,0.06)]'
                      : 'hover:text-text-primary'
                  }`}
                >
                  Magic Link
                </button>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-text-primary mb-1.5" htmlFor="login-email">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  disabled={submitting}
                  className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:text-text-muted/70"
                />
              </div>

              {!isMagicLink && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[13px] font-medium text-text-primary" htmlFor="login-password">
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-xs text-brand-primary hover:underline font-medium"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={submitting}
                    className="w-full h-10 px-3 rounded-lg border border-surface-border text-sm text-text-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15 bg-surface-bg/60 focus:bg-surface-card disabled:opacity-60 placeholder:text-text-muted/70"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="btn-press w-full h-11 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-medium transition-colors disabled:opacity-60 flex items-center justify-center gap-2 mt-2 cursor-pointer"
              >
                {submitting ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Authenticating...</span>
                  </span>
                ) : isMagicLink ? (
                  <span>Send Magic Link</span>
                ) : (
                  <span>Sign In</span>
                )}
              </button>
            </form>
          )}

          {/* Mock Mode Demo User Helper */}
          {!magicLinkSent && isMockMode && (
            <div className="mt-4 pt-4 border-t border-surface-border-subtle">
              <button
                type="button"
                onClick={handleDemoSignIn}
                disabled={submitting}
                className="btn-press w-full h-9 px-3 rounded-lg border border-surface-border bg-surface-subtle hover:bg-surface-track text-text-secondary hover:text-text-primary text-xs font-medium transition-colors disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Zap size={16} strokeWidth={1.5} className="text-text-muted" aria-hidden="true" />
                <span>Sign in as Demo User (demo-user@nittoo.local)</span>
              </button>
            </div>
          )}

          {/* Signup Switch Link */}
          <div className="mt-6 pt-5 border-t border-surface-border-subtle text-center text-xs text-text-secondary">
            <p>
              Don't have an account?{' '}
              <Link to="/signup" className="text-brand-primary font-medium hover:underline">
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* Auth Footer Note */}
      <footer className="py-4 text-center text-xs text-text-muted">
        Nittoo — Know What Lasts
      </footer>
    </div>
  );
};
