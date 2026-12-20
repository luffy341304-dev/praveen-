import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  FileUp,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus';
import type { AppState, NavTab, PyqAnalysisResult, SubjectId } from '../types';
import { analyzePyqPapers } from '../utils/api';

interface PyqAnalysisViewProps {
  state: AppState;
  onSaveAnalysis: (analysis: PyqAnalysisResult) => void;
  onNavigate: (tab: NavTab) => void;
}

export const PyqAnalysisView: React.FC<PyqAnalysisViewProps> = ({
  state,
  onSaveAnalysis,
  onNavigate,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pyqDocs = state.documents.filter(
    (d) =>
      d.docType === 'pyq' &&
      (subjectFilter === 'all' || d.subjectId === subjectFilter || d.subjectId === 'all')
  );

  const latestAnalysis =
    state.pyqAnalyses.find((a) => a.subjectId === subjectFilter) ||
    state.pyqAnalyses[0] ||
    null;

  const handleAnalyze = async () => {
    if (pyqDocs.length === 0) return;
    setError(null);
    setLoading(true);
    try {
      const res = await analyzePyqPapers({
        subject: subjectFilter === 'all' ? 'सभी विषय' : SUBJECT_MAP[subjectFilter].name,
        papers: pyqDocs.map((d) => ({
          year: d.year || 'अज्ञात',
          fileName: d.fileName,
          text: d.text,
        })),
      });
      onSaveAnalysis({
        ...res.analysis,
        subjectId: subjectFilter,
        analyzedAt: new Date().toISOString(),
        paperCount: res.paperCount,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PYQ विश्लेषण करने में त्रुटि आई।');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            पिछले 5 वर्षों के प्रश्न पत्र (PYQ) विश्लेषण
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            अपलोड किए गए पुराने प्रश्न पत्रों से दोहराए गए प्रश्न, अध्याय रुझान और अंक वितरण खोजें।
          </p>
        </div>
        <button
          onClick={() => onNavigate('blueprint')}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A30] text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer hover:border-blue-400"
        >
          <FileUp className="w-4 h-4" />
          PYQ PDF अपलोड करें
        </button>
      </div>

      {/* Mandatory Disclaimer */}
      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-indigo-950 dark:text-indigo-100 leading-relaxed">
          यह अनुभाग केवल आपके द्वारा अपलोड किए गए पिछले प्रश्न पत्रों का <strong>ऐतिहासिक विश्लेषण</strong> करता है। किसी भी पुराने प्रश्न के 2027 की बोर्ड परीक्षा में निश्चित रूप से आने की गारंटी नहीं है।
        </p>
      </div>

      {/* Filter & Action */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as SubjectId | 'all')}
            aria-label="विषय फ़िल्टर"
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="all">सभी विषय</option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            उपलब्ध PYQ पेपर: <strong>{pyqDocs.length}</strong>
          </span>
        </div>

        <button
          onClick={handleAnalyze}
          disabled={loading || pyqDocs.length === 0}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {loading ? 'विश्लेषण हो रहा है...' : 'PYQ विश्लेषण शुरू करें'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {!latestAnalysis ? (
        <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <BarChart3 className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
            अभी कोई PYQ विश्लेषण उपलब्ध नहीं है
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            ब्लूप्रिंट और PDF मैनेजर में &quot;पिछले वर्षों का प्रश्न पत्र (PYQ)&quot; चुनकर 2022–2026 के प्रश्न पत्र अपलोड करें, फिर यहाँ एक क्लिक में ऐतिहासिक विश्लेषण देखें।
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Summary */}
          <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-2">
            <p className="text-xs text-purple-700 dark:text-purple-300 font-medium">
              PYQ ऐतिहासिक विश्लेषण · {latestAnalysis.paperCount} प्रश्न पत्रों पर आधारित
            </p>
            <p className="text-sm sm:text-[15px] text-slate-800 dark:text-slate-200 leading-relaxed">
              {latestAnalysis.summary}
            </p>
          </div>

          {/* Frequent Chapters Chart */}
          {latestAnalysis.frequentChapters.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
                अध्याय-वार पूछे गए प्रश्नों की संख्या (अपलोड पेपर में)
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={latestAnalysis.frequentChapters.slice(0, 8)}
                    margin={{ top: 8, right: 8, left: -16, bottom: 20 }}
                  >
                    <XAxis
                      dataKey="chapter"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                    />
                    <YAxis tick={{ fill: '#64748b', fontSize: 11 }} allowDecimals={false} />
                    <Tooltip
                      formatter={(val) => [`${val} प्रश्न`, 'आवृत्ति']}
                      contentStyle={{ borderRadius: 12, fontSize: 12 }}
                    />
                    <Bar dataKey="questionCount" fill="#6D28D9" radius={[8, 8, 4, 4]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Repeated Questions & Question Types */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                बार-बार पूछे गए प्रश्न
              </h2>
              {latestAnalysis.repeatedQuestions.length === 0 ? (
                <p className="text-sm text-slate-500">कोई स्पष्ट दोहराया गया प्रश्न नहीं मिला।</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {latestAnalysis.repeatedQuestions.map((rq, idx) => (
                    <div key={idx} className="py-3 space-y-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                        {rq.question}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        वर्ष: {rq.yearsSeen.join(', ')} · {rq.frequency} बार दिखा
                        {rq.chapter ? ` · अध्याय: ${rq.chapter}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  प्रश्न प्रकार वितरण
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {latestAnalysis.questionTypes.map((qt, idx) => (
                    <div key={idx} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="text-slate-800 dark:text-slate-200">{qt.type}</span>
                      <span className="font-mono tabular-nums text-xs text-blue-700 dark:text-blue-300 font-semibold">
                        {qt.count} प्रश्न{qt.marks ? ` · ${qt.marks} अंक` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-2.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  प्रमुख ऐतिहासिक टॉपिक
                </h2>
                <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                  {latestAnalysis.importantTopics.map((topic, i) => (
                    <li key={i}>{topic}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Year-wise Trends */}
          {latestAnalysis.yearWiseTrends && latestAnalysis.yearWiseTrends.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {latestAnalysis.yearWiseTrends.map((yt, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                      वर्ष {yt.year}
                    </h3>
                    {yt.totalQuestionsFound ? (
                      <span className="text-xs text-slate-500 tabular-nums">
                        {yt.totalQuestionsFound} प्रश्न
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {yt.observations}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
