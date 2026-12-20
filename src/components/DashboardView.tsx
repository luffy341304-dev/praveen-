import React from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  FileCheck2,
  FileUp,
  FolderOpen,
  Plus,
  Target,
  Trophy,
  ArrowRight,
  Bot,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHAPTERS, SUBJECTS, SUBJECT_MAP } from '../data/syllabus';
import type { AppState, NavTab, SubjectId } from '../types';
import { getTodayIso } from '../utils/storage';
import { AboutDeveloperCard } from './InstagramElements';

interface DashboardViewProps {
  state: AppState;
  onNavigate: (tab: NavTab) => void;
  onOpenSubject: (subjectId: SubjectId) => void;
  onToggleTask: (taskId: string) => void;
  onLogStudyMinutes: (minutes: number) => void;
  onOpenTeacherWithPrompt: (subjectId: SubjectId, chapterTitle?: string, prompt?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  onNavigate,
  onOpenSubject,
  onToggleTask,
  onLogStudyMinutes,
}) => {
  const activeSubjects = SUBJECTS.filter(
    (s) => !s.optional || state.profile.includeSanskrit
  );
  const activeChapters = CHAPTERS.filter((c) =>
    activeSubjects.some((s) => s.id === c.subjectId)
  );
  const completedChapters = activeChapters.filter(
    (c) => state.chapterProgress[c.id]?.status === 'completed'
  ).length;
  const totalSyllabusPct =
    activeChapters.length > 0
      ? Math.round((completedChapters / activeChapters.length) * 100)
      : 0;

  const todayIso = getTodayIso();
  const todayLog = state.studyLogs.find((l) => l.date === todayIso);
  const todayMinutes = todayLog?.minutes || 0;
  const dailyGoal = Math.max(state.profile.dailyGoalMinutes || 180, 30);
  const dailyPct = Math.min(100, Math.round((todayMinutes / dailyGoal) * 100));

  const verifiedBlueprints = state.documents.filter(
    (d) => d.docType === 'blueprint' && d.verifiedOfficial
  );
  const hasAnyOfficialBlueprint = verifiedBlueprints.length > 0;

  // Exam countdown strictly from user-verified official date
  let daysRemaining: number | null = null;
  if (state.profile.verifiedExamDate) {
    const target = new Date(`${state.profile.verifiedExamDate}T09:00:00`);
    const now = new Date();
    const diff = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    daysRemaining = Number.isNaN(diff) ? null : diff;
  }

  // Last 7 days study bar chart data
  const dayNamesHi = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'];
  const weeklyData = Array.from({ length: 7 }).map((_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    const iso = d.toISOString().slice(0, 10);
    const log = state.studyLogs.find((l) => l.date === iso);
    return {
      day: dayNamesHi[d.getDay()],
      minutes: log?.minutes || 0,
      date: iso,
    };
  });

  const upcomingTasks = state.studyTasks
    .filter((t) => !t.completed)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);

  const avgScorePct =
    state.mockAttempts.length > 0
      ? Math.round(
          state.mockAttempts.reduce(
            (sum, a) => sum + (a.totalMarks > 0 ? (a.score / a.totalMarks) * 100 : 0),
            0
          ) / state.mockAttempts.length
        )
      : null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Hero Greeting Row */}
      <div className="rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 text-white p-5 sm:p-7 shadow-lg shadow-blue-600/15">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <p className="text-sm text-blue-100">
              कक्षा 10 RBSE 2027 · लक्ष्य {state.profile.targetPercent}%+
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              नमस्ते, {state.profile.name}
            </h1>
            <p className="text-sm sm:text-[15px] text-blue-50/95 leading-relaxed">
              आज का लक्ष्य {dailyGoal} मिनट अध्ययन है। अध्यायवार पढ़ाई, AI गुरु जी से समाधान और ब्लूप्रिंट आधारित मॉक टेस्ट के साथ लगातार आगे बढ़ें।
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={() => onNavigate('ai-teacher')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-blue-700 font-semibold text-sm hover:bg-blue-50 active:scale-[0.98] transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Bot className="w-4 h-4" />
                AI गुरु जी से पूछें
              </button>
              <button
                onClick={() => onNavigate('mock-test')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-medium text-sm active:scale-[0.98] transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                मॉक टेस्ट दें
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Exam Countdown Widget */}
          <div className="rounded-2xl bg-white/12 backdrop-blur-md border border-white/20 p-4 sm:p-5 min-w-[230px] shrink-0">
            <div className="flex items-center gap-2 text-xs text-blue-100 mb-2">
              <Calendar className="w-4 h-4" />
              <span>बोर्ड परीक्षा काउंटडाउन</span>
            </div>
            {daysRemaining !== null ? (
              <div>
                <div className="text-3xl font-bold tabular-nums tracking-tight">
                  {daysRemaining > 0 ? `${daysRemaining} दिन` : daysRemaining === 0 ? 'आज परीक्षा' : 'पूर्ण'}
                </div>
                <p className="text-xs text-blue-100 mt-1">
                  सत्यापित तिथि: {state.profile.verifiedExamDate}
                </p>
              </div>
            ) : (
              <div>
                <div className="text-sm font-semibold text-white">
                  आधिकारिक तिथि सेट नहीं है
                </div>
                <p className="text-xs text-blue-100/90 mt-1 leading-relaxed">
                  हम कोई अनुमानित तिथि नहीं दिखाते। आधिकारिक RBSE 2027 टाइम-टेबल आने पर सेटिंग्स में दर्ज करें।
                </p>
                <button
                  onClick={() => onNavigate('settings')}
                  className="mt-2.5 text-xs font-semibold text-white underline underline-offset-4 hover:text-blue-100 cursor-pointer"
                >
                  तिथि दर्ज करें
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Honest Official Blueprint Banner */}
      {!hasAnyOfficialBlueprint ? (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                Official 2027 blueprint not uploaded or verified.
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-200/90 mt-0.5 leading-relaxed">
                आधिकारिक 2027 ब्लूप्रिंट अपलोड या सत्यापित नहीं है। कृपया सटीक अंक वितरण और पैटर्न के लिए आधिकारिक PDF अपलोड करें।
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('blueprint')}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <FileUp className="w-4 h-4" />
            ब्लूप्रिंट अपलोड करें
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                {verifiedBlueprints.length} आधिकारिक ब्लूप्रिंट दस्तावेज़ अपलोड हैं
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-200/90 mt-0.5">
                प्रश्न जनरेटर और मॉक टेस्ट अब आपके अपलोड किए गए दस्तावेज़ को संदर्भ मान रहे हैं।
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('blueprint')}
            className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            दस्तावेज़ देखें
          </button>
        </div>
      )}

      {/* Official RBSE Blueprint Paper Generator Callout */}
      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-gradient-to-r from-indigo-50 via-blue-50 to-purple-50 dark:from-indigo-950/40 dark:via-blue-950/40 dark:to-purple-950/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 text-white flex items-center justify-center shrink-0">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Official RBSE Blueprint Paper Generator
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              RBSE 2026–27 के आधिकारिक Blueprint के अनुसार मॉडल पेपर बनाएं। अलग उत्तर कुंजी, 9-सूत्रीय सत्यापन और PDF डाउनलोड सहित।
            </p>
          </div>
        </div>
        <button
          onClick={() => onNavigate('paper-generator')}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:opacity-95 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
        >
          पेपर जनरेटर खोलें
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Centralized PDF Library Callout */}
      <div className="rounded-2xl border border-sky-200 dark:border-sky-800/70 bg-gradient-to-r from-sky-50 via-blue-50 to-indigo-50 dark:from-sky-950/35 dark:via-blue-950/35 dark:to-indigo-950/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-600 to-blue-600 text-white flex items-center justify-center shrink-0">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              केंद्रीय PDF लाइब्रेरी (Central PDF Library)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              नोट्स, PYQ, मॉडल पेपर, आधिकारिक Blueprint, महत्वपूर्ण प्रश्न और अभ्यास सामग्री के नवीनतम PDF सीधे देखें व डाउनलोड करें।
            </p>
          </div>
        </div>
        <button
          onClick={() => onNavigate('pdf-library')}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:opacity-95 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
        >
          PDF लाइब्रेरी खोलें
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* 4 Soft-Tinted Overview KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 p-4 sm:p-5">
          <div className="w-10 h-10 rounded-xl bg-blue-600/12 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 flex items-center justify-center mb-3">
            <BookOpen className="w-5 h-5" />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">कुल पाठ्यक्रम पूर्ण</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {totalSyllabusPct}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {completedChapters} / {activeChapters.length} अध्याय
          </p>
        </div>

        <div className="rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 p-4 sm:p-5">
          <div className="w-10 h-10 rounded-xl bg-indigo-600/12 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 flex items-center justify-center mb-3">
            <Clock className="w-5 h-5" />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">आज का अध्ययन</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {Math.floor(todayMinutes / 60)}घं {todayMinutes % 60}मि
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            दैनिक लक्ष्य का {dailyPct}%
          </p>
        </div>

        <div className="rounded-2xl bg-purple-50/90 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-900/60 p-4 sm:p-5">
          <div className="w-10 h-10 rounded-xl bg-purple-600/12 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 flex items-center justify-center mb-3">
            <Trophy className="w-5 h-5" />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">औसत टेस्ट स्कोर</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {avgScorePct !== null ? `${avgScorePct}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {state.mockAttempts.length} मॉक टेस्ट पूर्ण
          </p>
        </div>

        <div className="rounded-2xl bg-sky-50/90 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/60 p-4 sm:p-5">
          <div className="w-10 h-10 rounded-xl bg-sky-600/12 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center mb-3">
            <Target className="w-5 h-5" />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">अपलोड दस्तावेज़</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {state.documents.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ब्लूप्रिंट · PYQ · सिलेबस
          </p>
        </div>
      </div>

      {/* Main Split: Weekly Study Chart + Upcoming Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                साप्ताहिक अध्ययन प्रगति
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                पिछले 7 दिनों में दर्ज अध्ययन समय (मिनट)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onLogStudyMinutes(30)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/60 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                30 मिनट जोड़ें
              </button>
              <button
                onClick={() => onLogStudyMinutes(60)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-xs font-semibold hover:bg-purple-100 dark:hover:bg-purple-900/60 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                1 घंटा
              </button>
            </div>
          </div>

          <div className="h-56 w-full mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(37, 99, 235, 0.08)' }}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #e2e8f0',
                    fontSize: 13,
                  }}
                  formatter={(value) => [`${value} मिनट`, 'अध्ययन']}
                />
                <Bar dataKey="minutes" fill="#4F46E5" radius={[8, 8, 4, 4]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Upcoming Tasks */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                आगामी अध्ययन कार्य
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                दैनिक योजना से चुने गए कार्य (पूरा होने पर टिक करें)
              </p>
            </div>
            <button
              onClick={() => onNavigate('planner')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              सभी देखें
            </button>
          </div>

          {upcomingTasks.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                सभी कार्य पूर्ण हो चुके हैं!
              </p>
              <button
                onClick={() => onNavigate('planner')}
                className="mt-3 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                नया अध्ययन कार्य जोड़ें
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
              {upcomingTasks.map((task) => {
                const sub = SUBJECT_MAP[task.subjectId];
                return (
                  <button
                    key={task.id}
                    onClick={() => onToggleTask(task.id)}
                    className="w-full text-left py-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg px-1.5 transition-colors cursor-pointer min-h-[48px]"
                  >
                    <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {sub?.name} · {task.durationMin} मिनट · {task.date === todayIso ? 'आज' : task.date}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Subject-wise Progress Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              विषयवार तैयारी प्रगति
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              पाठ्यपुस्तक आधारित अध्याय सूची · किसी भी विषय पर क्लिक करके अध्यायवार अध्ययन शुरू करें
            </p>
          </div>
          <button
            onClick={() => onNavigate('subjects')}
            className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            सभी विषय
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeSubjects.map((subject) => {
            const subChapters = CHAPTERS.filter((c) => c.subjectId === subject.id);
            const doneCount = subChapters.filter(
              (c) => state.chapterProgress[c.id]?.status === 'completed'
            ).length;
            const inProgCount = subChapters.filter(
              (c) => state.chapterProgress[c.id]?.status === 'in_progress'
            ).length;
            const pct = subChapters.length
              ? Math.round((doneCount / subChapters.length) * 100)
              : 0;
            const hasDoc = state.documents.some(
              (d) => d.subjectId === subject.id && d.docType === 'blueprint'
            );

            return (
              <button
                key={subject.id}
                onClick={() => onOpenSubject(subject.id)}
                className="text-left rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 hover:border-blue-400/70 dark:hover:border-blue-500/60 p-5 transition-all hover:shadow-md cursor-pointer group flex flex-col"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {subject.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {subject.englishName} · {subChapters.length} अध्याय
                    </p>
                  </div>
                  <span className="text-lg font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {pct}%
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2.5 line-clamp-1">
                  {subject.description}
                </p>

                <div className="mt-4 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${subject.accentFrom}, ${subject.accentTo})`,
                    }}
                  />
                </div>

                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="tabular-nums">
                    {doneCount} पूर्ण · {inProgCount} जारी
                  </span>
                  <span>
                    {hasDoc ? 'ब्लूप्रिंट उपलब्ध' : 'ब्लूप्रिंट अपलोड बाकी'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* About Developer */}
      <AboutDeveloperCard />
    </div>
  );
};
