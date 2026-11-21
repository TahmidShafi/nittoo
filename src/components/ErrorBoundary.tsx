import React from 'react';
import { Link } from 'react-router-dom';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Route-level error boundary placed inside Layout so a single page crash
 * renders a calm recovery card while header and navigation stay functional.
 */
export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Route ErrorBoundary caught an error:', error, info);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="bg-surface-card border border-surface-border rounded-2xl p-6 sm:p-8 shadow-[0_1px_2px_rgba(26,29,26,0.04)] max-w-lg mx-auto my-8 text-center space-y-4"
        >
          <div className="space-y-2">
            <h1 className="text-lg font-medium text-text-primary">
              Something went wrong on this page
            </h1>
            <p className="text-sm text-text-secondary leading-relaxed">
              An unexpected error interrupted this view. Your data is safe — you can retry loading this page or return to your dashboard.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="btn-press h-10 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Retry
            </button>
            <Link
              to="/dashboard"
              className="btn-press inline-flex items-center h-10 px-4 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-text-primary text-sm font-medium transition-colors"
            >
              Back to dashboard
            </Link>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
