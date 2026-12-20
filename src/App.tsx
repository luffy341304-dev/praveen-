import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  Bot,
  CalendarDays,
  ClipboardCheck,
  FileCheck2,
  FileText,
  FileUp,
  FolderOpen,
  Globe2,
  GraduationCap,
  HelpCircle,
  Home,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { AiTeacherView } from './components/AiTeacherView';
import { AnalyticsView } from './components/AnalyticsView';
import { BlueprintPaperGeneratorView } from './components/BlueprintPaperGeneratorView';
import { BlueprintPdfView } from './components/BlueprintPdfView';
import { DashboardView } from './components/DashboardView';
import { INSTAGRAM_URL, INSTAGRAM_USERNAME, InstagramIcon } from './components/InstagramElements';
import { LoginView } from './components/LoginView';
import { MockTestView } from './components/MockTestView';
import { PdfLibraryView } from './components/PdfLibraryView';
import { PlannerView } from './components/PlannerView';
import { PyqAnalysisView } from './components/PyqAnalysisView';
import { QuestionsView } from './components/QuestionsView';
import { SettingsView } from './components/SettingsView';
import { SstSpecialView } from './components/SstSpecialView';
import { SubjectsView } from './components/SubjectsView';
import { auth, authPersistenceReady, googleProvider } from './firebase/config';
import {
  clearChatMessagesCloud,
  deleteDocumentCloud,
  deleteStudyTaskCloud,
  ensureUserAccountAndLoadState,
  resetStudentCloudData,
  saveChapterProgressCloud,
  saveChatMessageCloud,
  saveDocumentCloud,
  saveMockAttemptCloud,
  saveNoteCloud,
  savePyqAnalysisCloud,
  saveStudyLogCloud,
  saveStudyTaskCloud,
  saveUserProfileCloud,
  updateDocumentCloud,
} from './firebase/firestoreService';
import type {
  AppState,
  ChapterProgress,
  ChatMessage,
  MockTestAttempt,
  NavTab,
  PracticeQuestion,
  PyqAnalysisResult,
  SavedNote,
  StudentProfile,
  StudyTask,
  SubjectId,
  UploadedDocument,
} from './types';
import { clearLegacyLocalState, createDefaultState, getTodayIso } from './utils/storage';

const LOGIN_PATH = '/login';

const TAB_PATHS: Record<NavTab, string> = {
  dashboard: '/dashboard',
  subjects: '/subjects',
  sst: '/sst',
  'ai-teacher': '/ai-teacher',
  questions: '/questions',
  'mock-test': '/mock-test',
  'paper-generator': '/paper-generator',
  'pdf-library': '/pdf-library',
  blueprint: '/blueprint',
  pyq: '/pyq',
  planner: '/planner',
  analytics: '/analytics',
  settings: '/settings',
};

const PATH_TO_TAB = Object.entries(TAB_PATHS).reduce<Record<string, NavTab>>(
  (acc, [tab, path]) => {
    acc[path] = tab as NavTab;
    return acc;
  },
  {}
);

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned || '/';
}

function getTabFromPath(pathname: string): NavTab | null {
  return PATH_TO_TAB[normalizePathname(pathname)] || null;
}

function replaceUrl(path: string): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname !== path || window.location.search || window.location.hash) {
    window.history.replaceState(null, '', path);
  }
}

function pushUrl(path: string): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname !== path) {
    window.history.pushState(null, '', path);
  }
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'study' | 'board' | 'track';
}> = [
  { id: 'dashboard', label: 'डैशबोर्ड', shortLabel: 'होम', icon: Home, group: 'study' },
  { id: 'subjects', label: 'विषय एवं अध्याय', shortLabel: 'विषय', icon: BookOpen, group: 'study' },
  { id: 'sst', label: 'सामाजिक विज्ञान विशेष', shortLabel: 'SST', icon: Globe2, group: 'study' },
  { id: 'ai-teacher', label: 'AI गुरु जी (शिक्षक)', shortLabel: 'AI गुरु', icon: Bot, group: 'study' },
  { id: 'questions', label: 'महत्वपूर्ण प्रश्न बैंक', shortLabel: 'प्रश्न', icon: HelpCircle, group: 'study' },
  { id: 'mock-test', label: 'मॉक टेस्ट प्रणाली', shortLabel: 'टेस्ट', icon: ClipboardCheck, group: 'board' },
  { id: 'paper-generator', label: 'आधिकारिक Blueprint पेपर', shortLabel: 'पेपर', icon: FileCheck2, group: 'board' },
  { id: 'pdf-library', label: 'केंद्रीय PDF लाइब्रेरी', shortLabel: 'लाइब्रेरी', icon: FolderOpen, group: 'board' },
  { id: 'blueprint', label: 'ब्लूप्रिंट व PDF अपलोड', shortLabel: 'PDF', icon: FileUp, group: 'board' },
  { id: 'pyq', label: 'PYQ विश्लेषण', shortLabel: 'PYQ', icon: FileText, group: 'board' },
  { id: 'planner', label: 'दैनिक अध्ययन योजना', shortLabel: 'योजना', icon: CalendarDays, group: 'track' },
  { id: 'analytics', label: 'प्रदर्शन विश्लेषण', shortLabel: 'प्रगति', icon: BarChart3, group: 'track' },
  { id: 'settings', label: 'सेटिंग्स एवं प्रोफ़ाइल', shortLabel: 'सेटिंग्स', icon: Settings, group: 'track' },
];

const MORE_TABS: NavTab[] = ['sst', 'questions', 'paper-generator', 'pdf-library', 'blueprint', 'pyq', 'planner', 'analytics', 'settings'];

function mapAuthErrorToHindi(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google लॉगिन विंडो बंद कर दी गई। कृपया पुनः प्रयास करें।';
  }
  if (code === 'auth/popup-blocked') {
    return 'ब्राउज़र ने लॉगिन पॉपअप रोक दिया। कृपया पॉपअप की अनुमति दें और पुनः प्रयास करें।';
  }
  if (code === 'auth/network-request-failed') {
    return 'इंटरनेट कनेक्शन उपलब्ध नहीं है। कृपया नेटवर्क जांचकर पुनः प्रयास करें।';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'यह डोमेन Firebase Authentication में अधिकृत नहीं है। कृपया Firebase Console में Authorized domains जांचें।';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Firebase में Google Sign-In प्रदाता सक्षम नहीं है। कृपया Firebase Console में इसे सक्षम करें।';
  }
  if (code === 'auth/user-disabled') {
    return 'यह खाता निष्क्रिय कर दिया गया है। कृपया किसी अन्य Google खाते से प्रयास करें।';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'यह ईमेल पहले से किसी अन्य लॉगिन विधि से पंजीकृत है।';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/internal-error') {
    return 'लॉगिन सत्यापन विफल रहा। कृपया कुछ क्षण बाद पुनः प्रयास करें।';
  }
  return 'Google से लॉगिन करने में समस्या आई। कृपया पुनः प्रयास करें।';
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [state, setState] = useState<AppState>(() => createDefaultState());
  const [activeTab, setActiveTab] = useState<NavTab>(
    () => (typeof window !== 'undefined' ? getTabFromPath(window.location.pathname) : null) || 'dashboard'
  );
  const [selectedSubject, setSelectedSubject] = useState<SubjectId>('science');
  const [teacherChapter, setTeacherChapter] = useState<string>('');
  const [teacherPrompt, setTeacherPrompt] = useState<string>('');
  const [questionChapter, setQuestionChapter] = useState<string>('');
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  const chapterDebounceRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const authCheckSeqRef = useRef(0);
  const authUserRef = useRef<User | null>(null);

  const clearPendingChapterSaves = useCallback(() => {
    Object.values(chapterDebounceRef.current).forEach((timer) => clearTimeout(timer));
    chapterDebounceRef.current = {};
  }, []);

  const resetToLoggedOutState = useCallback(() => {
    clearPendingChapterSaves();
    clearLegacyLocalState();
    authUserRef.current = null;
    setAuthUser(null);
    setDataLoading(false);
    setSyncError(null);
    setMoreSheetOpen(false);
    setActiveTab('dashboard');
    setState((prev) => {
      const fresh = createDefaultState();
      fresh.theme = prev.theme;
      return fresh;
    });
    replaceUrl(LOGIN_PATH);
  }, [clearPendingChapterSaves]);

  // Keep ref in sync for popstate and async guards
  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  // Clear pending debounce timers on unmount
  useEffect(() => () => clearPendingChapterSaves(), [clearPendingChapterSaves]);

  // Sync Tailwind dark class
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  // Listen to Firebase Auth state & enforce strict auth gate before rendering dashboard
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {
        if (!active) return;
        const seq = ++authCheckSeqRef.current;

        if (!user || user.isAnonymous || !user.emailVerified) {
          if (user) {
            // Never allow anonymous or unverified sessions into protected student routes
            signOut(auth).catch(() => {});
            setAuthError('कृपया अपने सत्यापित Google खाते से लॉगिन करें।');
          }
          resetToLoggedOutState();
          setAuthReady(true);
          return;
        }

        const requestedTab = getTabFromPath(window.location.pathname);
        const targetTab: NavTab = requestedTab || 'dashboard';
        if (!requestedTab) {
          replaceUrl(TAB_PATHS.dashboard);
        } else {
          replaceUrl(TAB_PATHS[requestedTab]);
        }

        authUserRef.current = user;
        setAuthUser(user);
        setAuthError(null);
        setActiveTab(targetTab);
        setDataLoading(true);
        setSyncError(null);
        setAuthReady(true);

        try {
          const cloudState = await ensureUserAccountAndLoadState(user);
          if (!active || seq !== authCheckSeqRef.current) return;
          setState(cloudState);
        } catch (err) {
          if (!active || seq !== authCheckSeqRef.current) return;
          console.error('Cloud load error:', err);
          setSyncError('क्लाउड डेटा लोड करने में समस्या आई। कृपया पुनः प्रयास करें।');
          const fallback = createDefaultState();
          fallback.profile.name = user.displayName || user.email?.split('@')[0] || 'विद्यार्थी';
          setState(fallback);
        } finally {
          if (active && seq === authCheckSeqRef.current) {
            setDataLoading(false);
          }
        }
      },
      (err) => {
        if (!active) return;
        console.error('Firebase auth state error:', err);
        setAuthError('लॉगिन स्थिति जाँचने में समस्या आई। कृपया पुनः लॉगिन करें।');
        resetToLoggedOutState();
        setAuthReady(true);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [resetToLoggedOutState]);

  // Enforce route guard if auth state is ready and user is unauthenticated
  useEffect(() => {
    if (authReady && !authUser && normalizePathname(window.location.pathname) !== LOGIN_PATH) {
      replaceUrl(LOGIN_PATH);
    }
  }, [authReady, authUser]);

  // Protect browser Back/Forward navigation across student routes
  useEffect(() => {
    const handlePopState = () => {
      if (!authReady) return;
      if (!authUserRef.current) {
        replaceUrl(LOGIN_PATH);
        return;
      }
      const nextTab = getTabFromPath(window.location.pathname);
      if (nextTab) {
        setActiveTab(nextTab);
      } else {
        setActiveTab('dashboard');
        replaceUrl(TAB_PATHS.dashboard);
      }
      setMoreSheetOpen(false);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [authReady]);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await authPersistenceReady;
      const credential = await signInWithPopup(auth, googleProvider);
      if (!credential.user || credential.user.isAnonymous || !credential.user.emailVerified) {
        await signOut(auth).catch(() => {});
        setAuthError('कृपया अपने सत्यापित Google खाते से लॉगिन करें।');
        resetToLoggedOutState();
        return;
      }
      // Route directly to dashboard after explicit sign-in
      replaceUrl(TAB_PATHS.dashboard);
      setActiveTab('dashboard');
    } catch (err) {
      setAuthError(mapAuthErrorToHindi(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    authCheckSeqRef.current += 1;
    clearPendingChapterSaves();
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Logout error:', err);
      setAuthError('लॉगआउट के दौरान समस्या आई। कृपया पुनः प्रयास करें।');
    } finally {
      resetToLoggedOutState();
    }
  };

  const navigate = useCallback((tab: NavTab) => {
    if (!authUserRef.current) {
      replaceUrl(LOGIN_PATH);
      return;
    }
    setActiveTab(tab);
    setMoreSheetOpen(false);
    pushUrl(TAB_PATHS[tab]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const toggleTheme = () => {
    const nextTheme: 'light' | 'dark' = state.theme === 'dark' ? 'light' : 'dark';
    setState((prev) => ({ ...prev, theme: nextTheme }));
    if (authUser) {
      saveUserProfileCloud(authUser.uid, state.profile, nextTheme).catch((e) =>
        console.error('Theme sync failed:', e)
      );
    }
  };

  const openSubject = (subjectId: SubjectId) => {
    setSelectedSubject(subjectId);
    navigate('subjects');
  };

  const openTeacherWithPrompt = (
    subjectId: SubjectId,
    chapterTitle = '',
    prompt = ''
  ) => {
    setSelectedSubject(subjectId);
    setTeacherChapter(chapterTitle);
    setTeacherPrompt(prompt);
    navigate('ai-teacher');
  };

  const openQuestionsForChapter = (subjectId: SubjectId, chapterTitle: string) => {
    setSelectedSubject(subjectId);
    setQuestionChapter(chapterTitle);
    navigate('questions');
  };

  const updateChapterProgress = (
    chapterId: string,
    patch: Partial<ChapterProgress>
  ) => {
    const existing: ChapterProgress = state.chapterProgress[chapterId] || {
      status: 'not_started',
      confidence: 0,
      revisedCount: 0,
    };
    const merged: ChapterProgress = { ...existing, ...patch };
    setState((prev) => ({
      ...prev,
      chapterProgress: {
        ...prev.chapterProgress,
        [chapterId]: merged,
      },
    }));

    if (authUser) {
      // Debounce note/slider writes by 1s to avoid excessive Firestore write usage
      if (chapterDebounceRef.current[chapterId]) {
        clearTimeout(chapterDebounceRef.current[chapterId]);
      }
      chapterDebounceRef.current[chapterId] = setTimeout(() => {
        saveChapterProgressCloud(authUser.uid, chapterId, merged).catch((e) =>
          console.error('Chapter progress sync failed:', e)
        );
      }, 1000);
    }
  };

  const logStudyMinutes = (minutes: number) => {
    const today = getTodayIso();
    const existing = state.studyLogs.find((l) => l.date === today);
    const updated = existing
      ? { ...existing, minutes: Math.min(1440, existing.minutes + minutes) }
      : { date: today, minutes: Math.min(1440, minutes), chaptersTouched: 1 };

    setState((prev) => {
      const idx = prev.studyLogs.findIndex((l) => l.date === today);
      const nextLogs = [...prev.studyLogs];
      if (idx >= 0) nextLogs[idx] = updated;
      else nextLogs.push(updated);
      return { ...prev, studyLogs: nextLogs };
    });

    if (authUser) {
      saveStudyLogCloud(authUser.uid, updated).catch((e) =>
        console.error('Study log sync failed:', e)
      );
    }
  };

  const toggleTask = (taskId: string) => {
    const target = state.studyTasks.find((t) => t.id === taskId);
    if (!target) return;
    const updated = { ...target, completed: !target.completed };
    setState((prev) => ({
      ...prev,
      studyTasks: prev.studyTasks.map((t) => (t.id === taskId ? updated : t)),
    }));
    if (authUser) {
      saveStudyTaskCloud(authUser.uid, updated).catch((e) =>
        console.error('Task toggle sync failed:', e)
      );
    }
  };

  const addTask = (task: StudyTask) => {
    setState((prev) => ({ ...prev, studyTasks: [task, ...prev.studyTasks] }));
    if (authUser) {
      saveStudyTaskCloud(authUser.uid, task).catch((e) =>
        console.error('Task create sync failed:', e)
      );
    }
  };

  const deleteTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      studyTasks: prev.studyTasks.filter((t) => t.id !== taskId),
    }));
    if (authUser) {
      deleteStudyTaskCloud(authUser.uid, taskId).catch((e) =>
        console.error('Task delete sync failed:', e)
      );
    }
  };

  const addMessages = (msgs: ChatMessage[]) => {
    setState((prev) => ({
      ...prev,
      chatMessages: [...prev.chatMessages, ...msgs].slice(-40),
    }));
    if (authUser) {
      msgs.forEach((m) => {
        saveChatMessageCloud(authUser.uid, m).catch((e) =>
          console.error('Chat message sync failed:', e)
        );
      });
    }
  };

  const clearChat = () => {
    const idsToDelete = state.chatMessages.map((m) => m.id);
    const fallback = createDefaultState().chatMessages;
    setState((prev) => ({ ...prev, chatMessages: fallback }));
    if (authUser) {
      clearChatMessagesCloud(authUser.uid, idsToDelete).catch((e) =>
        console.error('Clear chat sync failed:', e)
      );
    }
  };

  const saveNote = (note: SavedNote) => {
    setState((prev) => ({
      ...prev,
      savedNotes: [note, ...prev.savedNotes].slice(0, 40),
    }));
    if (authUser) {
      saveNoteCloud(authUser.uid, note).catch((e) =>
        console.error('Note sync failed:', e)
      );
    }
  };

  const saveGeneratedQuestions = (key: string, questions: PracticeQuestion[]) => {
    setState((prev) => ({
      ...prev,
      savedQuestions: {
        ...prev.savedQuestions,
        [key]: questions,
      },
    }));
  };

  const addDocument = (docItem: UploadedDocument) => {
    setState((prev) => ({ ...prev, documents: [docItem, ...prev.documents] }));
    if (authUser) {
      saveDocumentCloud(authUser.uid, docItem).catch((e) =>
        console.error('Document sync failed:', e)
      );
    }
  };

  const updateDocument = (id: string, patch: Partial<UploadedDocument>) => {
    setState((prev) => ({
      ...prev,
      documents: prev.documents.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    }));
    if (authUser) {
      updateDocumentCloud(authUser.uid, id, patch).catch((e) =>
        console.error('Document update sync failed:', e)
      );
    }
  };

  const deleteDocument = (id: string) => {
    setState((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== id),
    }));
    if (authUser) {
      deleteDocumentCloud(authUser.uid, id).catch((e) =>
        console.error('Document delete sync failed:', e)
      );
    }
  };

  const savePyqAnalysis = (analysis: PyqAnalysisResult) => {
    setState((prev) => ({
      ...prev,
      pyqAnalyses: [
        analysis,
        ...prev.pyqAnalyses.filter((a) => a.subjectId !== analysis.subjectId),
      ],
    }));
    if (authUser) {
      savePyqAnalysisCloud(authUser.uid, analysis).catch((e) =>
        console.error('PYQ analysis sync failed:', e)
      );
    }
  };

  const completeMockAttempt = (attempt: MockTestAttempt) => {
    setState((prev) => ({
      ...prev,
      mockAttempts: [attempt, ...prev.mockAttempts].slice(0, 30),
    }));
    if (authUser) {
      saveMockAttemptCloud(authUser.uid, attempt).catch((e) =>
        console.error('Mock attempt sync failed:', e)
      );
    }
  };

  const updateProfile = (patch: Partial<StudentProfile>) => {
    const merged = { ...state.profile, ...patch };
    setState((prev) => ({ ...prev, profile: merged }));
    if (authUser) {
      saveUserProfileCloud(authUser.uid, merged, state.theme).catch((e) =>
        console.error('Profile sync failed:', e)
      );
    }
  };

  const applyExamDate = (dateRaw: string, note: string) => {
    const isoMatch = dateRaw.match(/\d{4}-\d{2}-\d{2}/);
    updateProfile({
      verifiedExamDate: isoMatch ? isoMatch[0] : dateRaw,
      examDateSourceNote: note,
    });
    navigate('settings');
  };

  const handleResetAll = async () => {
    const current = state;
    const fresh = createDefaultState();
    fresh.theme = state.theme;
    fresh.profile.name = authUser?.displayName || state.profile.name;
    setState(fresh);
    if (authUser) {
      await resetStudentCloudData(authUser.uid, current).catch((e) =>
        console.error('Reset cloud failed:', e)
      );
      await saveUserProfileCloud(authUser.uid, fresh.profile, fresh.theme).catch((e) =>
        console.error('Profile reset sync failed:', e)
      );
    }
  };

  // --- AUTH LOADING GATE ---
  if (!authReady || (authUser && dataLoading)) {
    return (
      <div className="min-h-dvh bg-[#F6F8FC] dark:bg-[#0B1020] flex flex-col items-center justify-center p-6 text-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/20">
          <GraduationCap className="w-9 h-9" />
        </div>
        <div>
          <p className="text-lg font-bold text-slate-900 dark:text-white">
            RBSE AI BOARD MASTER
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 inline-flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            {authUser ? 'आपकी पढ़ाई प्रगति लोड हो रही है...' : 'सत्यापन जाँच जारी है...'}
          </p>
        </div>
      </div>
    );
  }

  // --- LOGIN GATE ---
  if (!authUser) {
    return (
      <LoginView
        theme={state.theme}
        loading={authLoading}
        error={authError}
        onGoogleLogin={handleGoogleLogin}
        onToggleTheme={toggleTheme}
      />
    );
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const renderGroup = (group: 'study' | 'board' | 'track', title: string) => (
    <div className="space-y-1">
      <p className="px-3 text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-1">
        {title}
      </p>
      {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => navigate(item.id)}
            className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-all cursor-pointer whitespace-nowrap ${
              active
                ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-sm shadow-blue-600/20'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Icon className="w-[18px] h-[18px] shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#F6F8FC] dark:bg-[#0B1020] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 xl:w-72 lg:fixed lg:inset-y-0 lg:left-0 bg-white dark:bg-[#131A30] border-r border-slate-200/80 dark:border-slate-800 z-30">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800">
          <button
            onClick={() => navigate('dashboard')}
            className="text-left w-full cursor-pointer"
          >
            <div className="text-base font-extrabold tracking-tight bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              RBSE AI BOARD MASTER
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              कक्षा 10 · हिंदी माध्यम · 2027
            </p>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3.5 space-y-5">
          {renderGroup('study', 'अध्ययन एवं अभ्यास')}
          {renderGroup('board', 'बोर्ड दस्तावेज़ व परीक्षा')}
          {renderGroup('track', 'योजना व प्रगति')}
        </nav>

        {/* Signed-in Google Profile Card + Logout */}
        <div className="p-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2.5 px-1">
            {authUser.photoURL ? (
              <img
                src={authUser.photoURL}
                alt={authUser.displayName || 'Student'}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-blue-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                {(authUser.displayName || authUser.email || 'S')[0].toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {authUser.displayName || state.profile.name}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {authUser.email}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={toggleTheme}
              className="min-h-[38px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer hover:border-blue-400"
            >
              {state.theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  लाइट
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-indigo-600" />
                  डार्क
                </>
              )}
            </button>
            <button
              onClick={handleLogout}
              className="min-h-[38px] px-2 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 text-xs font-semibold text-red-600 dark:text-red-400 flex items-center justify-center gap-1.5 cursor-pointer hover:bg-red-100 dark:hover:bg-red-950/60"
            >
              <LogOut className="w-3.5 h-3.5" />
              लॉगआउट
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col lg:pl-64 xl:pl-72 min-w-0">
        {/* Compact Sticky Top Header */}
        <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-[#131A30]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="lg:hidden font-extrabold text-sm bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent whitespace-nowrap shrink-0">
              RBSE 90+
            </span>
            <span className="lg:hidden text-slate-300 dark:text-slate-700">/</span>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {activeNavMeta.label}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => navigate('settings')}
              className="lg:hidden flex items-center cursor-pointer"
              aria-label="प्रोफ़ाइल और लॉगआउट"
            >
              {authUser.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName || 'Student'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center">
                  {(authUser.displayName || authUser.email || 'S')[0].toUpperCase()}
                </div>
              )}
            </button>
            <button
              onClick={toggleTheme}
              aria-label="थीम बदलें"
              className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {state.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>
            <button
              onClick={() => navigate('ai-teacher')}
              className="hidden sm:inline-flex min-h-[38px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Bot className="w-4 h-4" />
              AI गुरु जी
            </button>
          </div>
        </header>

        {/* Main Scroll Area */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-10">
          {syncError && (
            <div className="mb-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-100">
              {syncError}
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={navigate}
              onOpenSubject={openSubject}
              onToggleTask={toggleTask}
              onLogStudyMinutes={logStudyMinutes}
              onOpenTeacherWithPrompt={openTeacherWithPrompt}
            />
          )}

          {activeTab === 'subjects' && (
            <SubjectsView
              state={state}
              selectedSubject={selectedSubject}
              onSelectSubject={setSelectedSubject}
              onUpdateChapterProgress={updateChapterProgress}
              onOpenTeacher={openTeacherWithPrompt}
              onOpenQuestions={openQuestionsForChapter}
              onSaveNote={saveNote}
            />
          )}

          {activeTab === 'sst' && (
            <SstSpecialView
              state={state}
              onOpenTeacher={openTeacherWithPrompt}
              onOpenQuestions={openQuestionsForChapter}
            />
          )}

          {activeTab === 'questions' && (
            <QuestionsView
              state={state}
              initialSubject={selectedSubject}
              initialChapter={questionChapter}
              onSaveGeneratedQuestions={saveGeneratedQuestions}
            />
          )}

          {activeTab === 'ai-teacher' && (
            <AiTeacherView
              state={state}
              initialSubject={selectedSubject}
              initialChapter={teacherChapter}
              initialPrompt={teacherPrompt}
              onClearInitialPrompt={() => setTeacherPrompt('')}
              onAddMessages={addMessages}
              onClearChat={clearChat}
              onSaveNote={saveNote}
            />
          )}

          {activeTab === 'mock-test' && (
            <MockTestView state={state} onCompleteAttempt={completeMockAttempt} />
          )}

          {activeTab === 'paper-generator' && (
            <BlueprintPaperGeneratorView
              authUser={authUser}
              state={state}
              onNavigate={navigate}
            />
          )}

          {activeTab === 'pdf-library' && (
            <PdfLibraryView authUser={authUser} />
          )}

          {activeTab === 'blueprint' && (
            <BlueprintPdfView
              state={state}
              onAddDocument={addDocument}
              onUpdateDocument={updateDocument}
              onDeleteDocument={deleteDocument}
              onApplyExamDate={applyExamDate}
            />
          )}

          {activeTab === 'pyq' && (
            <PyqAnalysisView
              state={state}
              onSaveAnalysis={savePyqAnalysis}
              onNavigate={navigate}
            />
          )}

          {activeTab === 'planner' && (
            <PlannerView
              state={state}
              onAddTask={addTask}
              onToggleTask={toggleTask}
              onDeleteTask={deleteTask}
              onLogStudyMinutes={logStudyMinutes}
            />
          )}

          {activeTab === 'analytics' && <AnalyticsView state={state} />}

          {activeTab === 'settings' && (
            <SettingsView
              state={state}
              authUser={authUser}
              onLogout={handleLogout}
              onUpdateProfile={updateProfile}
              onToggleTheme={toggleTheme}
              onImportState={(next) => setState(next)}
              onResetAll={handleResetAll}
            />
          )}

          <footer className="mt-10 pt-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              RBSE AI BOARD MASTER · कक्षा 10 (2027)
            </span>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-pink-600 dark:text-pink-400 hover:underline"
            >
              <InstagramIcon className="w-4 h-4" />
              <span>Follow {INSTAGRAM_USERNAME} on Instagram</span>
            </a>
          </footer>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="मोबाइल नेविगेशन"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#131A30]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {(
            [
              { id: 'dashboard', label: 'होम', icon: Home },
              { id: 'subjects', label: 'विषय', icon: BookOpen },
              { id: 'ai-teacher', label: 'AI गुरु', icon: Bot },
              { id: 'mock-test', label: 'टेस्ट', icon: ClipboardCheck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`flex flex-col items-center justify-center min-h-[48px] gap-0.5 cursor-pointer ${
                  active
                    ? 'text-blue-600 dark:text-blue-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-tight whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}

          <button
            onClick={() => setMoreSheetOpen(true)}
            className={`flex flex-col items-center justify-center min-h-[48px] gap-0.5 cursor-pointer ${
              MORE_TABS.includes(activeTab)
                ? 'text-purple-600 dark:text-purple-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[11px] leading-tight whitespace-nowrap">अधिक</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      {moreSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end"
          onClick={() => setMoreSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white dark:bg-[#131A30] p-5 pb-8 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                अन्य अध्ययन उपकरण
              </h3>
              <button
                onClick={() => setMoreSheetOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="बंद करें"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {NAV_ITEMS.filter((i) => MORE_TABS.includes(i.id)).map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`min-h-[52px] px-3.5 py-3 rounded-2xl border text-left flex items-center gap-2.5 cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white border-transparent'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="text-xs font-semibold leading-snug">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
