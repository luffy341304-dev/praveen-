import React, { useRef, useState } from 'react';
import {
  Download,
  LogOut,
  Moon,
  RotateCcw,
  Save,
  Sun,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppState, StudentProfile } from '../types';
import { downloadTextFile } from '../utils/storage';
import { AboutDeveloperCard } from './InstagramElements';
import { LegalModal } from './LegalModal';
import { PWAInstallCard } from './PWAInstallButton';

interface SettingsViewProps {
  state: AppState;
  authUser: User;
  onLogout: () => void;
  onUpdateProfile: (patch: Partial<StudentProfile>) => void;
  onToggleTheme: () => void;
  onImportState: (next: AppState) => void;
  onResetAll: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  authUser,
  onLogout,
  onUpdateProfile,
  onToggleTheme,
  onImportState,
  onResetAll,
}) => {
  const importRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(state.profile.name);
  const [target, setTarget] = useState(state.profile.targetPercent);
  const [dailyGoal, setDailyGoal] = useState(state.profile.dailyGoalMinutes);
  const [examDate, setExamDate] = useState(state.profile.verifiedExamDate);
  const [examNote, setExamNote] = useState(state.profile.examDateSourceNote);
  const [includeSanskrit, setIncludeSanskrit] = useState(state.profile.includeSanskrit);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      name: name.trim() || 'विद्यार्थी',
      targetPercent: Math.min(100, Math.max(50, target)),
      dailyGoalMinutes: Math.min(720, Math.max(30, dailyGoal)),
      verifiedExamDate: examDate,
      examDateSourceNote: examNote.trim(),
      includeSanskrit,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleExport = () => {
    downloadTextFile(
      `rbse-2027-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      'application/json'
    );
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppState;
        if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
          throw new Error('अमान्य बैकअप फ़ाइल।');
        }
        onImportState(parsed);
      } catch {
        setImportError('बैकअप फ़ाइल पढ़ी नहीं जा सकी। कृपया मान्य JSON बैकअप चुनें।');
      }
    };
    reader.readAsText(file);
    if (importRef.current) importRef.current.value = '';
  };

  return (
    <div className="space-y-5 max-w-3xl animate-fade-in">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          सेटिंग्स एवं विद्यार्थी प्रोफ़ाइल
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          अपना नाम, लक्ष्य, आधिकारिक 2027 परीक्षा तिथि, थीम और डेटा बैकअप प्रबंधित करें।
        </p>
      </div>

      {/* Google Account Profile Card */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {authUser.photoURL ? (
            <img
              src={authUser.photoURL}
              alt={authUser.displayName || 'Student'}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border-2 border-blue-100 dark:border-blue-900 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-600 to-purple-600 text-white font-bold text-xl flex items-center justify-center shrink-0">
              {(authUser.displayName || authUser.email || 'S')[0].toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              Google खाते से लॉगिन
            </p>
            <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
              {authUser.displayName || state.profile.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {authUser.email}
            </p>
          </div>
        </div>
        <button
          onClick={onLogout}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 text-sm font-semibold text-red-600 dark:text-red-400 inline-flex items-center justify-center gap-2 cursor-pointer hover:bg-red-100 dark:hover:bg-red-950/60 whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4" />
          लॉगआउट करें
        </button>
      </div>

      {/* Theme Toggle Card */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            दिखावट (थीम)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            रात में पढ़ाई के लिए डार्क मोड या दिन में लाइट मोड चुनें।
          </p>
        </div>
        <button
          onClick={onToggleTheme}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          {state.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
          {state.theme === 'dark' ? 'लाइट मोड' : 'डार्क मोड'}
        </button>
      </div>

      {/* Profile Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          विद्यार्थी विवरण और आधिकारिक परीक्षा तिथि
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              विद्यार्थी का नाम
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              लक्ष्य प्रतिशत (%)
            </label>
            <input
              type="number"
              min={50}
              max={100}
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              दैनिक अध्ययन लक्ष्य (मिनट)
            </label>
            <input
              type="number"
              min={30}
              max={720}
              step={15}
              value={dailyGoal}
              onChange={(e) => setDailyGoal(Number(e.target.value))}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              सत्यापित आधिकारिक RBSE 2027 परीक्षा तिथि
            </label>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            परीक्षा तिथि स्रोत नोट (जैसे: RBSE आधिकारिक टाइम-टेबल PDF)
          </label>
          <input
            type="text"
            value={examNote}
            onChange={(e) => setExamNote(e.target.value)}
            placeholder="स्रोत का नाम लिखें (वैकल्पिक)"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={includeSanskrit}
            onChange={(e) => setIncludeSanskrit(e.target.checked)}
            className="w-4 h-4 accent-blue-600 rounded"
          />
          तृतीय भाषा के रूप में संस्कृत (वैकल्पिक) डैशबोर्ड पर शामिल करें
        </label>

        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            परिवर्तन सहेजें
          </button>
          {savedNotice && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              सेटिंग्स सहेजी गईं!
            </span>
          )}
        </div>
      </form>

      {/* Data Backup & Reset */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            स्थानीय डेटा बैकअप और पुनर्स्थापना
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            आपकी संपूर्ण प्रगति, मॉक टेस्ट, नोट्स और अपलोड किए गए पाठ आपके ब्राउज़र में सुरक्षित रूप से सहेजे जाते हैं।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleExport}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 cursor-pointer hover:border-blue-400"
          >
            <Download className="w-4 h-4" />
            बैकअप डाउनलोड (.json)
          </button>

          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImport}
            className="hidden"
          />
          <button
            onClick={() => importRef.current?.click()}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 cursor-pointer hover:border-blue-400"
          >
            <Upload className="w-4 h-4" />
            बैकअप पुनर्स्थापित करें
          </button>

          {!confirmReset ? (
            <button
              onClick={() => setConfirmReset(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-red-200 dark:border-red-900 text-sm font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-2 cursor-pointer hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <RotateCcw className="w-4 h-4" />
              सारा डेटा रीसेट करें
            </button>
          ) : (
            <div className="inline-flex items-center gap-2">
              <button
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                }}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                हाँ, रीसेट करें
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
              >
                रद्द करें
              </button>
            </div>
          )}
        </div>
        {importError && <p className="text-xs text-red-600">{importError}</p>}
      </div>

      {/* Install App (PWA) */}
      <PWAInstallCard />

      {/* About Developer */}
      <AboutDeveloperCard />

      {/* Legal Links */}
      <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
        <button
          onClick={() => setLegalDoc('privacy')}
          className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
        >
          Privacy Policy (गोपनीयता नीति)
        </button>
        <span aria-hidden="true">·</span>
        <button
          onClick={() => setLegalDoc('terms')}
          className="text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
        >
          Terms &amp; Conditions (नियम एवं शर्तें)
        </button>
      </div>

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
};
