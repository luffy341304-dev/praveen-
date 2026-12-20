import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Bot,
  CloudCheck,
  GraduationCap,
  Loader2,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { LegalModal } from './LegalModal';

interface LoginViewProps {
  theme: 'light' | 'dark';
  loading: boolean;
  error: string | null;
  onGoogleLogin: () => void;
  onToggleTheme: () => void;
}

const GoogleGLogo: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const LoginView: React.FC<LoginViewProps> = ({
  theme,
  loading,
  error,
  onGoogleLogin,
  onToggleTheme,
}) => {
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);

  return (
    <div className="min-h-dvh bg-[#F6F8FC] dark:bg-[#0B1020] text-slate-900 dark:text-slate-100 flex flex-col justify-between px-4 py-6 sm:px-6 relative overflow-hidden">
      {/* Subtle Blue-Purple Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-24 w-96 h-96 rounded-full bg-blue-500/12 dark:bg-blue-600/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-24 w-96 h-96 rounded-full bg-purple-500/12 dark:bg-purple-600/15 blur-3xl"
      />

      {/* Top Row: Minimal Theme Switch */}
      <div className="relative z-10 w-full max-w-5xl mx-auto flex justify-end">
        <button
          onClick={onToggleTheme}
          aria-label="थीम बदलें"
          className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-[#131A30]/85 backdrop-blur-sm flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer hover:border-blue-400 transition-colors"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-indigo-600" />
          )}
        </button>
      </div>

      {/* Center Login Card */}
      <main className="relative z-10 w-full max-w-md mx-auto my-6 animate-fade-in">
        <div className="rounded-3xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 shadow-xl shadow-blue-900/5 dark:shadow-black/30 p-7 sm:p-9 space-y-6">
          {/* App Logo & Name */}
          <div className="text-center space-y-3">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 text-white shadow-lg shadow-blue-600/25 flex items-center justify-center">
              <GraduationCap className="w-9 h-9" />
            </div>

            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight bg-gradient-to-r from-blue-700 via-indigo-600 to-purple-700 dark:from-blue-400 dark:via-indigo-300 dark:to-purple-400 bg-clip-text text-transparent">
                RBSE AI BOARD MASTER
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                कक्षा 10 · हिंदी माध्यम · 2027 बोर्ड परीक्षा
              </p>
            </div>

            <div className="pt-1">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white text-balance">
                अपनी बोर्ड तैयारी शुरू करें!
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                अपने Google खाते से सुरक्षित लॉगिन करें ताकि आपकी पढ़ाई, मॉक टेस्ट और नोट्स हर डिवाइस पर सुरक्षित रहें।
              </p>
            </div>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs sm:text-sm text-red-800 dark:text-red-200 flex items-start gap-2.5 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Continue with Google Button */}
          <button
            onClick={onGoogleLogin}
            disabled={loading}
            className="w-full min-h-[52px] px-5 py-3 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-900 dark:text-white font-semibold text-[15px] shadow-sm active:scale-[0.99] transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                <span>लॉगिन हो रहा है...</span>
              </>
            ) : (
              <>
                <GoogleGLogo />
                <span>Continue with Google</span>
              </>
            )}
          </button>

          {/* Trust Note */}
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center flex items-center justify-center gap-1.5 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>हम आपका Google पासवर्ड कभी सेव नहीं करते।</span>
          </p>

          {/* Compact Value Highlights */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-center">
            <div className="space-y-1">
              <BookOpenCheck className="w-5 h-5 mx-auto text-blue-600 dark:text-blue-400" />
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 leading-tight">
                अध्यायवार तैयारी
              </p>
            </div>
            <div className="space-y-1">
              <Bot className="w-5 h-5 mx-auto text-indigo-600 dark:text-indigo-400" />
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 leading-tight">
                AI गुरु जी
              </p>
            </div>
            <div className="space-y-1">
              <CloudCheck className="w-5 h-5 mx-auto text-purple-600 dark:text-purple-400" />
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 leading-tight">
                क्लाउड सिंक
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Legal Links */}
      <footer className="relative z-10 w-full max-w-md mx-auto text-center space-y-2 pb-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          लॉगिन करके आप हमारी शर्तों से सहमत होते हैं:
        </p>
        <div className="flex items-center justify-center gap-4 text-xs font-semibold">
          <button
            onClick={() => setLegalDoc('privacy')}
            className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Privacy Policy
          </button>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
          <button
            onClick={() => setLegalDoc('terms')}
            className="text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
          >
            Terms &amp; Conditions
          </button>
        </div>
      </footer>

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
};
