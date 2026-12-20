import React from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp, AlertCircle, CheckCircle2 } from 'lucide-react';
import { CHAPTERS, SUBJECTS, SUBJECT_MAP } from '../data/syllabus';
import type { AppState } from '../types';

interface AnalyticsViewProps {
  state: AppState;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ state }) => {
  const activeSubjects = SUBJECTS.filter(
    (s) => !s.optional || state.profile.includeSanskrit
  );

  // Subject-wise marks % from real completed mock tests
  const subjectPerfData = activeSubjects.map((sub) => {
    const attempts = state.mockAttempts.filter((a) => a.subjectId === sub.id);
    const totalScore = attempts.reduce((s, a) => s + a.score, 0);
    const totalMax = attempts.reduce((s, a) => s + a.totalMarks, 0);
    const subChapters = CHAPTERS.filter((c) => c.subjectId === sub.id);
    const doneCount = subChapters.filter(
      (c) => state.chapterProgress[c.id]?.status === 'completed'
    ).length;
    return {
      name: sub.name,
      marksPct: totalMax > 0 ? Math.round((totalScore / totalMax) * 100) : 0,
      tests: attempts.length,
      syllabusPct: subChapters.length
        ? Math.round((doneCount / subChapters.length) * 100)
        : 0,
    };
  });

  const overallMarksPct =
    state.mockAttempts.length > 0
      ? Math.round(
          (state.mockAttempts.reduce((s, a) => s + a.score, 0) /
            Math.max(1, state.mockAttempts.reduce((s, a) => s + a.totalMarks, 0))) *
            100
        )
      : null;

  const avgAccuracy =
    state.mockAttempts.length > 0
      ? Math.round(
          state.mockAttempts.reduce((s, a) => s + a.accuracy, 0) /
            state.mockAttempts.length
        )
      : null;

  // Strong & Weak chapters computed from student's actual progress + mock test weak topics
  const strongChapters = CHAPTERS.filter((c) => {
    const p = state.chapterProgress[c.id];
    return p && (p.status === 'completed' || p.confidence >= 80);
  });

  const weakChaptersFromProgress = CHAPTERS.filter((c) => {
    const p = state.chapterProgress[c.id];
    return p && (p.status === 'needs_revision' || (p.confidence > 0 && p.confidence < 50));
  });

  const weakTopicsFromTests = Array.from(
    new Set(state.mockAttempts.flatMap((a) => a.weakTopics))
  ).slice(0, 8);

  const suggestions: string[] = [];
  if (state.documents.filter((d) => d.docType === 'blueprint').length === 0) {
    suggestions.push('सटीक बोर्ड अंक वितरण जानने के लिए आधिकारिक RBSE 2027 ब्लूप्रिंट PDF अपलोड करें।');
  }
  if (state.mockAttempts.length === 0) {
    suggestions.push('अपनी तैयारी स्तर की जाँच के लिए प्रत्येक विषय का कम से कम एक मॉक टेस्ट दें।');
  } else if (overallMarksPct !== null && overallMarksPct < state.profile.targetPercent) {
    suggestions.push(
      `आपका वर्तमान औसत स्कोर ${overallMarksPct}% है। ${state.profile.targetPercent}%+ लक्ष्य के लिए नीचे दिए गए कमजोर टॉपिक दोहराएँ।`
    );
  }
  if (weakChaptersFromProgress.length > 0) {
    suggestions.push(
      `${weakChaptersFromProgress.length} अध्यायों को रिवीज़न की आवश्यकता चिह्नित है — उन्हें इस सप्ताह की दैनिक योजना में जोड़ें।`
    );
  }
  if (suggestions.length === 0) {
    suggestions.push('आपकी तैयारी सही दिशा में है! नियमित रिवीज़न और साप्ताहिक पूर्ण टेस्ट जारी रखें।');
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          प्रदर्शन विश्लेषण (Performance Analysis)
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          विषयवार अंक, सटीकता प्रतिशत, टेस्ट इतिहास, मजबूत व कमजोर अध्याय और सुधार सुझाव।
        </p>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 p-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">कुल मॉक टेस्ट</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {state.mockAttempts.length}
          </p>
        </div>
        <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 p-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">औसत अंक प्रतिशत</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {overallMarksPct !== null ? `${overallMarksPct}%` : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-900/60 p-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">औसत सटीकता</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {avgAccuracy !== null ? `${avgAccuracy}%` : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/60 p-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">लक्ष्य प्रतिशत</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {state.profile.targetPercent}%+
          </p>
        </div>
      </div>

      {/* Subject-wise Marks & Syllabus Chart */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">
          विषयवार सिलेबस पूर्णता और मॉक टेस्ट स्कोर (%)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          नीला: सिलेबस पूर्णता · बैंगनी: मॉक टेस्ट औसत अंक
        </p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={subjectPerfData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
              <Bar dataKey="syllabusPct" name="सिलेबस %" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={28} />
              <Bar dataKey="marksPct" name="टेस्ट अंक %" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Strong vs Weak Chapters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
          <h2 className="text-base font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" />
            मजबूत अध्याय ({strongChapters.length})
          </h2>
          {strongChapters.length === 0 ? (
            <p className="text-sm text-slate-500">
              जब आप विषय अनुभाग में किसी अध्याय को पूर्ण या उच्च आत्मविश्वास चिह्नित करेंगे, वह यहाँ दिखेगा।
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {strongChapters.slice(0, 8).map((c) => (
                <li key={c.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-800 dark:text-slate-200 truncate">
                    {SUBJECT_MAP[c.subjectId].name}: {c.title}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-emerald-600 shrink-0">
                    {state.chapterProgress[c.id]?.confidence || 0}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
          <h2 className="text-base font-bold text-amber-700 dark:text-amber-400 flex items-center gap-2">
            <AlertCircle className="w-5 h-5" />
            कमजोर अध्याय और रिवीज़न टॉपिक
          </h2>
          {weakChaptersFromProgress.length === 0 && weakTopicsFromTests.length === 0 ? (
            <p className="text-sm text-slate-500">
              मॉक टेस्ट देने या अध्याय स्थिति &quot;रिवीज़न चाहिए&quot; सेट करने पर कमजोर टॉपिक यहाँ सूचीबद्ध होंगे।
            </p>
          ) : (
            <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
              {weakChaptersFromProgress.map((c) => (
                <p key={c.id}>
                  • {SUBJECT_MAP[c.subjectId].name}: <strong>{c.title}</strong>
                </p>
              ))}
              {weakTopicsFromTests.map((t, i) => (
                <p key={`wt-${i}`}>• टेस्ट से कमजोर टॉपिक: <strong>{t}</strong></p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Improvement Suggestions */}
      <div className="rounded-2xl bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-950/35 dark:to-purple-950/35 border border-indigo-100 dark:border-indigo-900/60 p-5 space-y-2.5">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          सुधार के सुझाव (90%+ लक्ष्य हेतु)
        </h2>
        <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
          {suggestions.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>

      {/* Test History Table */}
      {state.mockAttempts.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            पूर्ण टेस्ट इतिहास
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-2 pr-3 font-semibold">टेस्ट</th>
                  <th className="py-2 px-3 font-semibold">विषय</th>
                  <th className="py-2 px-3 font-semibold">अंक</th>
                  <th className="py-2 px-3 font-semibold">सटीकता</th>
                  <th className="py-2 pl-3 font-semibold">तिथि</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {state.mockAttempts.map((att) => (
                  <tr key={att.id}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                      {att.title}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                      {SUBJECT_MAP[att.subjectId].name}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
                      {att.score}/{att.totalMarks}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">{att.accuracy}%</td>
                    <td className="py-2.5 pl-3 text-xs text-slate-500 tabular-nums">
                      {new Date(att.takenAt).toLocaleDateString('hi-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
