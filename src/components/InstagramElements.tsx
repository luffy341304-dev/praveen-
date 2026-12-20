import React from 'react';
import { ExternalLink, Sparkles } from 'lucide-react';

export const INSTAGRAM_USERNAME = '@pravinsain34';
export const INSTAGRAM_URL = 'https://www.instagram.com/pravinsain34/';

export const InstagramIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

export const InstagramConnectCard: React.FC = () => (
  <section
    aria-label="Connect With Us"
    className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#131A30] border border-pink-200 dark:border-pink-800/70 p-5 sm:p-6 shadow-sm"
  >
    <div className="pointer-events-none absolute -right-12 -top-12 w-40 h-40 rounded-full opacity-15 blur-2xl bg-pink-500 bg-gradient-to-tr from-[#feda75] via-[#d62976] to-[#4f5bd5]" />

    <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="flex items-start gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-pink-600 bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white border border-pink-400/40 dark:border-pink-300/30 flex items-center justify-center shrink-0 shadow-md">
          <InstagramIcon className="w-6 h-6 text-white shrink-0" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
            <span>Connect With Us</span>
            <span className="text-xs font-semibold text-pink-600 dark:text-pink-400">
              {INSTAGRAM_USERNAME}
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            RBSE कक्षा 10 (2027) के नए अपडेट्स, परीक्षा टिप्स और महत्वपूर्ण अध्ययन पोस्ट के लिए हमारे आधिकारिक Instagram प्रोफ़ाइल से जुड़ें। (Instagram लॉगिन की कोई आवश्यकता नहीं है।)
          </p>
        </div>
      </div>

      <a
        href={INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-pink-600 bg-gradient-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af] border border-pink-400/40 dark:border-pink-300/30 text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-md hover:opacity-95 active:scale-[0.98] transition-all"
      >
        <InstagramIcon className="w-4 h-4 text-white shrink-0" />
        <span>Follow on Instagram</span>
        <ExternalLink className="w-3.5 h-3.5 text-white opacity-90 shrink-0" />
      </a>
    </div>
  </section>
);

export const AboutDeveloperCard: React.FC = () => (
  <section
    aria-label="About Developer"
    className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-3"
  >
    <div className="flex items-center gap-2.5">
      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 text-white flex items-center justify-center shrink-0">
        <Sparkles className="w-4 h-4" />
      </div>
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          About Developer
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          ऐप और डेवलपर विवरण
        </p>
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
      <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-4 py-3">
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          App Name
        </p>
        <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
          RBSE AI BOARD MASTER
        </p>
      </div>

      <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Developer Instagram
          </p>
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-bold text-pink-600 dark:text-pink-400 hover:underline inline-flex items-center gap-1.5 mt-0.5 truncate"
          >
            <InstagramIcon className="w-4 h-4 shrink-0" />
            <span>{INSTAGRAM_USERNAME}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </div>
    </div>
  </section>
);
