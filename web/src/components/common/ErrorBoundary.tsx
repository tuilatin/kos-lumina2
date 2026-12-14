import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * ErrorBoundary — wraps any subtree, catches render errors gracefully.
 * Usage: <ErrorBoundary><MyPage /></ErrorBoundary>
 */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6">
          <div className="p-4 bg-red-50 rounded-full mb-4">
            <AlertTriangle size={36} className="text-red-400" />
          </div>
          <h2 className="text-lg font-bold text-gray-800 mb-1">Something went wrong</h2>
          <p className="text-sm text-gray-500 mb-1 max-w-md">
            An unexpected error occurred while rendering this page.
          </p>
          {this.state.error && (
            <p className="text-xs font-mono text-red-500 bg-red-50 border border-red-100 rounded px-3 py-2 mb-4 max-w-lg break-all">
              {this.state.error.message}
            </p>
          )}
          <div className="flex gap-3">
            <button onClick={this.handleReset}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 transition-colors">
              <RefreshCw size={14} /> Try Again
            </button>
            <button onClick={() => { window.location.href = '/'; }}
              className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors">
              Go to Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
