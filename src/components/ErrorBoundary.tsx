import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'अप्रत्याशित त्रुटि आई।',
    };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#F6F8FC] dark:bg-[#0B1020] flex items-center justify-center p-5">
          <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              कुछ तकनीकी समस्या आई है
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              कृपया पेज को पुनः लोड करें। आपका सहेजा गया डेटा सुरक्षित है।
            </p>
            <button
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              पुनः लोड करें
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
