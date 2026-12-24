import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected application error.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendlyText = this.state.message;
      const lower = (this.state.message || '').toLowerCase();
      if (
        lower.includes('failed to fetch dynamically imported module') ||
        lower.includes('importing a module script failed') ||
        lower.includes('error loading dynamically imported module')
      ) {
        friendlyText =
          'A page update finished loading in the background. Please click Reload Application to refresh to the latest version.';
      } else {
        try {
          const parsed = JSON.parse(this.state.message);
          if (parsed.error) {
            friendlyText = `${parsed.operationType?.toUpperCase() || 'DB'} access error on ${parsed.path || 'record'}: ${parsed.error}`;
          }
        } catch {
          // Keep raw message
        }
      }

      return (
        <div className="min-h-screen bg-[#F9F9F8] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-stone-200 rounded-xl p-8">
            <div className="flex items-center gap-3 text-red-700 mb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-lg font-semibold">Something interrupted your session</h2>
            </div>
            <p className="text-sm text-stone-600 leading-relaxed mb-6 break-words">
              {friendlyText}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
