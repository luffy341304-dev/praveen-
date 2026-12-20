import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallCard: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Hide automatically when already running as an installed PWA or unsupported desktop browser
  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  return (
    <>
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              ऐप इंस्टॉल करें (PWA)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isIOS
                ? 'होम स्क्रीन पर जोड़कर इसे मोबाइल ऐप की तरह तुरंत खोलें।'
                : 'तेज़ और फ़ुल-स्क्रीन अनुभव के लिए अपने डिवाइस पर इंस्टॉल करें।'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={isInstallable ? install : () => setShowIOSGuide(true)}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 hover:opacity-95 transition"
        >
          <Download className="w-4 h-4" />
          {isInstallable ? 'इंस्टॉल करें' : 'कैसे जोड़ें'}
        </button>
      </div>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                iPhone / iPad पर इंस्टॉल करें
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="बंद करें"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
              <li>Safari टूलबार में <strong>Share</strong> बटन टैप करें।</li>
              <li>नीचे स्क्रॉल करके <strong>Add to Home Screen</strong> चुनें।</li>
              <li>ऊपर दाईं ओर <strong>Add</strong> पर टैप करें।</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              ठीक है
            </button>
          </div>
        </div>
      )}
    </>
  );
};
