// ==============================================================================
// Nittoo Shared Application Layout
// Sticky top header with brand logo, desktop pill navigation, mobile app bottom bar
// Optimized for 375px mobile responsiveness & high-resolution desktop clarity
// ==============================================================================

import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutGrid, Archive, TrendingUp, User } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { NittooLogo } from './NittooLogo';
import { ErrorBoundary } from './ErrorBoundary';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut, isDemoMode, exitDemoMode } = useAuth();

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/login');
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  const handleExitDemo = async () => {
    try {
      await exitDemoMode();
      navigate('/login');
    } catch (err) {
      console.error('Exit demo error:', err);
    }
  };

  const handleDemoSignUp = async () => {
    try {
      await exitDemoMode();
      navigate('/signup');
    } catch (err) {
      console.error('Sign up navigation error:', err);
    }
  };

  const navLinks = [
    {
      to: '/dashboard',
      label: 'Dashboard',
      icon: <LayoutGrid size={16} strokeWidth={1.5} aria-hidden="true" />,
    },
    {
      to: '/inventory',
      label: 'Inventory',
      icon: <Archive size={16} strokeWidth={1.5} aria-hidden="true" />,
    },
    {
      to: '/analytics',
      label: 'Analytics',
      icon: <TrendingUp size={16} strokeWidth={1.5} aria-hidden="true" />,
    },
    {
      to: '/account',
      label: 'Account',
      icon: <User size={16} strokeWidth={1.5} aria-hidden="true" />,
    },
  ];

  const checkIsActive = (linkTo: string) => {
    if (location.pathname === linkTo) return true;
    if (linkTo === '/dashboard' && location.pathname.startsWith('/product/')) return true;
    if (linkTo === '/inventory' && location.pathname === '/add-inventory') return true;
    return false;
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface-bg text-text-primary">
      {/* Persistent Demo Mode Banner (slim, light, compact) */}
      {isDemoMode && (
        <div
          role="status"
          className="bg-primary-50 text-brand-dark text-xs px-4 py-2 border-b border-primary-200/70 animate-banner-in"
        >
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
            <p className="font-normal sm:truncate">
              <span className="sm:hidden">Demo mode · data stays in this browser</span>
              <span className="hidden sm:inline">
                Demo — sample data stored only in this browser.{' '}
                <button
                  type="button"
                  onClick={handleDemoSignUp}
                  className="underline font-medium text-brand-primary hover:text-brand-dark cursor-pointer transition-colors"
                >
                  Sign up to save your own.
                </button>
              </span>
            </p>
            <button
              type="button"
              onClick={handleExitDemo}
              className="btn-press shrink-0 h-7 px-3 rounded-md bg-surface-card hover:bg-surface-subtle border border-primary-200 text-brand-dark font-medium transition-colors cursor-pointer"
            >
              Exit demo
            </button>
          </div>
        </div>
      )}

      {/* Desktop & Mobile Top Header */}
      <header className="sticky top-0 z-30 border-b border-surface-border bg-surface-card/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          {/* Brand Logo */}
          <div className="flex items-center gap-8">
            <NittooLogo variant="horizontal" size="md" clickable />

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1" aria-label="Desktop primary">
              {navLinks.map((link) => {
                const isActive = checkIsActive(link.to);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    className={`btn-press inline-flex items-center gap-2 h-9 px-3 rounded-lg text-[13px] transition-colors ${
                      isActive
                        ? 'bg-brand-primary-light text-brand-primary font-medium'
                        : 'text-text-secondary hover:text-text-primary hover:bg-surface-subtle font-normal'
                    }`}
                  >
                    <span className={isActive ? 'text-brand-primary' : 'text-text-muted'}>
                      {link.icon}
                    </span>
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* User Account / Identity Bar */}
          <div className="flex items-center gap-3">
            {user && (
              <div
                className="hidden sm:flex items-center gap-2 text-xs font-mono text-text-muted px-2 py-1"
                title={user.email}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-brand-primary shrink-0" aria-hidden="true" />
                <span className="max-w-[180px] truncate">{user.email}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              className="btn-press h-9 px-3 text-[13px] font-medium text-text-secondary hover:text-text-primary rounded-lg hover:bg-surface-subtle border border-transparent hover:border-surface-border transition-colors cursor-pointer"
              aria-label="Sign out of your account"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 mb-20 md:mb-8">
        <div key={location.pathname} className="animate-page-in">
          <ErrorBoundary resetKey={location.pathname}>
            {children}
          </ErrorBoundary>
        </div>
      </main>

      {/* Mobile Deliberate Bottom Navigation Bar (Fixed, 375px+ compliant) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-card/95 backdrop-blur-md border-t border-surface-border px-2 py-2 shadow-[0_-4px_16px_rgba(26,29,26,0.05)] grid grid-cols-4 gap-1"
        aria-label="Mobile primary bottom navigation"
      >
        {navLinks.map((link) => {
          const isActive = checkIsActive(link.to);
          return (
            <Link
              key={link.to}
              to={link.to}
              className={`btn-press min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-lg transition-colors ${
                isActive
                  ? 'text-brand-primary bg-brand-primary-light font-medium'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-subtle font-normal'
              }`}
            >
              <span className={isActive ? 'text-brand-primary' : 'text-text-muted'}>
                {link.icon}
              </span>
              <span className="text-[11px] leading-none">
                {link.label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Desktop Minimal Footer */}
      <footer className="hidden md:block border-t border-surface-border-subtle py-6 text-center text-xs text-text-muted">
        <p className="flex items-center justify-center gap-2">
          <span>Nittoo</span>
          <span aria-hidden="true">·</span>
          <span>Know What Lasts</span>
        </p>
      </footer>
    </div>
  );
};
