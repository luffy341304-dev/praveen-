import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  CHAPTERS,
  DEMO_PRACTICE_QUESTIONS,
  SUBJECTS,
  SUBJECT_MAP,
} from '../data/syllabus';
import type {
  AppState,
  PracticeQuestion,
  QuestionCategory,
  SubjectId,
} from '../types';
import { generateImportantQuestions, getBlueprintContextForSubject } from '../utils/api';
import { printHindiNoteAsPdf } from '../utils/storage';

interface QuestionsViewProps {
  state: AppState;
  initialSubject: SubjectId;
  initialChapter?: string;
  onSaveGeneratedQuestions: (key: string, questions: PracticeQuestion[]) => void;
}

const CATEGORIES: Array<{ id: QuestionCategory; label: string }> = [
  { id: 'mixed', label: 'मिश्रित प्रश्न' },
  { id: 'mcq', label: 'MCQ (1 अंक)' },
  { id: 'very_short', label: 'अतिलघूत्तरात्मक' },
  { id: 'short', label: 'लघूत्तरात्मक' },
  { id: 'long', label: 'दीर्घ उत्तरीय' },
  { id: 'objective', label: 'वस्तुनिष्ठ / रिक्त स्थान' },
  { id: 'numerical', label: 'संख्यात्मक (Maths/Sci)' },
  { id: 'map', label: 'मानचित्र (SST)' },
];

export const QuestionsView: React.FC<QuestionsViewProps> = ({
  state,
  initialSubject,
  initialChapter,
  onSaveGeneratedQuestions,
}) => {
  const [subjectId, setSubjectId] = useState<SubjectId>(initialSubject);
  const subjectChapters = CHAPTERS.filter((c) => c.subjectId === subjectId);
  const [chapterTitle, setChapterTitle] = useState<string>(
    initialChapter || subjectChapters[0]?.title || ''
  );
  const [category, setCategory] = useState<QuestionCategory>('mixed');
  const [count, setCount] = useState<number>(6);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [selectedMcq, setSelectedMcq] = useState<Record<string, number>>({});

  useEffect(() => {
    setSubjectId(initialSubject);
    if (initialChapter) {
      setChapterTitle(initialChapter);
    } else {
      const first = CHAPTERS.find((c) => c.subjectId === initialSubject);
      if (first) setChapterTitle(first.title);
    }
  }, [initialSubject, initialChapter]);

  const storageKey = `${subjectId}::${chapterTitle}::${category}`;
  const generatedList = state.savedQuestions[storageKey];
  const displayQuestions: PracticeQuestion[] =
    generatedList && generatedList.length > 0 ? generatedList : DEMO_PRACTICE_QUESTIONS;
  const showingDemo = !generatedList || generatedList.length === 0;

  const hasBlueprint = state.documents.some(
    (d) =>
      d.docType === 'blueprint' &&
      (d.subjectId === subjectId || d.subjectId === 'all')
  );

  const handleGenerate = async () => {
    if (!chapterTitle) return;
    setError(null);
    setLoading(true);
    try {
      const ctx = getBlueprintContextForSubject(state.documents, subjectId);
      const res = await generateImportantQuestions({
        subject: SUBJECT_MAP[subjectId].name,
        chapter: chapterTitle,
        category,
        count,
        blueprintContext: ctx || undefined,
      });

      const formatted: PracticeQuestion[] = res.questions.map((q, i) => ({
        ...q,
        id: `q-${Date.now()}-${i}`,
        sourceLabel: res.hasBlueprint ? 'आधिकारिक ब्लूप्रिंट आधारित AI' : 'AI अभ्यास',
      }));
      onSaveGeneratedQuestions(storageKey, formatted);
      setRevealedIds({});
      setSelectedMcq({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'प्रश्न बनाने में त्रुटि आई।');
    } finally {
      setLoading(false);
    }
  };

  const handleExportPdf = () => {
    const md = displayQuestions
      .map(
        (q, idx) =>
          `## प्रश्न ${idx + 1} (${q.type} · अभ्यास अंक: ${q.suggestedMarks})\n${q.question}\n${
            q.options && q.options.length
              ? q.options.map((o, oi) => `- (${String.fromCharCode(65 + oi)}) ${o}`).join('\n')
              : ''
          }\n**उत्तर:** ${q.answer}\n**व्याख्या:** ${q.explanation}`
      )
      .join('\n\n');
    printHindiNoteAsPdf(
      `${SUBJECT_MAP[subjectId].name} — ${chapterTitle}`,
      showingDemo ? 'DEMO अभ्यास प्रश्न बैंक' : 'AI-सहायता प्राप्त प्रश्न एवं उत्तर',
      md
    );
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            महत्वपूर्ण प्रश्न बैंक (अध्यायवार)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            MCQ, अतिलघूत्तरात्मक, लघूत्तरात्मक, दीर्घ उत्तरीय, संख्यात्मक और मानचित्र प्रश्न।
          </p>
        </div>
        <button
          onClick={handleExportPdf}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A30] text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer hover:border-blue-400"
        >
          <Printer className="w-4 h-4" />
          PDF डाउनलोड / प्रिंट
        </button>
      </div>

      {/* Controls */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              विषय
            </label>
            <select
              value={subjectId}
              onChange={(e) => {
                const next = e.target.value as SubjectId;
                setSubjectId(next);
                const first = CHAPTERS.find((c) => c.subjectId === next);
                setChapterTitle(first?.title || '');
              }}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
            >
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              अध्याय
            </label>
            <select
              value={chapterTitle}
              onChange={(e) => setChapterTitle(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
            >
              {subjectChapters.map((c) => (
                <option key={c.id} value={c.title}>
                  अध्याय {c.number}: {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              प्रश्न संख्या
            </label>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value={4}>4 प्रश्न</option>
              <option value={6}>6 प्रश्न</option>
              <option value={8}>8 प्रश्न</option>
              <option value={10}>10 प्रश्न</option>
            </select>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                category === cat.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            {hasBlueprint ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                अपलोड ब्लूप्रिंट के संदर्भ के साथ प्रश्न तैयार होंगे।
              </>
            ) : (
              <>
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                Official 2027 blueprint not uploaded or verified. (अंक केवल अभ्यास हेतु सुझाए गए हैं।)
              </>
            )}
          </p>

          <button
            onClick={handleGenerate}
            disabled={loading}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:opacity-95 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? 'प्रश्न तैयार हो रहे हैं...' : 'नए प्रश्न व उत्तर बनाएं'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {showingDemo && (
        <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 px-1">
          नीचे केवल DEMO अभ्यास नमूना प्रश्न दिख रहे हैं। चुने गए अध्याय के प्रश्न बनाने के लिए ऊपर &quot;नए प्रश्न व उत्तर बनाएं&quot; दबाएँ।
        </p>
      )}

      {/* Questions List */}
      <div className="space-y-3">
        {displayQuestions.map((q, idx) => {
          const isOpen = Boolean(revealedIds[q.id]);
          const picked = selectedMcq[q.id];
          const hasOptions = Array.isArray(q.options) && q.options.length > 0;

          return (
            <div
              key={q.id}
              className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-blue-700 dark:text-blue-400">
                  प्रश्न {idx + 1}
                </span>
                <span aria-hidden="true">·</span>
                <span>{q.type}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">सुझावित अंक: {q.suggestedMarks}</span>
                <span aria-hidden="true">·</span>
                <span>{q.sourceLabel}</span>
              </div>

              <h3 className="text-[15px] sm:text-base font-semibold text-slate-900 dark:text-white leading-relaxed">
                {q.question}
              </h3>

              {hasOptions && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {q.options!.map((opt, oi) => {
                    const isPicked = picked === oi;
                    const isCorrect = q.correctIndex === oi;
                    let cls =
                      'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 text-slate-800 dark:text-slate-200 hover:border-blue-400';
                    if (picked !== undefined) {
                      if (isCorrect) {
                        cls =
                          'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200';
                      } else if (isPicked) {
                        cls =
                          'border-red-500 bg-red-50 dark:bg-red-950/50 text-red-900 dark:text-red-200';
                      }
                    }
                    return (
                      <button
                        key={oi}
                        onClick={() => {
                          setSelectedMcq((prev) => ({ ...prev, [q.id]: oi }));
                          setRevealedIds((prev) => ({ ...prev, [q.id]: true }));
                        }}
                        className={`text-left min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm flex items-center gap-2.5 cursor-pointer transition-colors ${cls}`}
                      >
                        <span className="w-6 h-6 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">
                          {String.fromCharCode(65 + oi)}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pt-1">
                <button
                  onClick={() =>
                    setRevealedIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                  }
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer min-h-[34px]"
                >
                  {isOpen ? 'उत्तर छुपाएँ' : 'उत्तर और व्याख्या देखें'}
                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>

              {isOpen && (
                <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-100 dark:border-blue-900/60 p-4 space-y-2 text-sm">
                  <p className="font-semibold text-slate-900 dark:text-white leading-relaxed">
                    उत्तर: <span className="font-normal text-slate-800 dark:text-slate-200">{q.answer}</span>
                  </p>
                  {q.explanation && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      व्याख्या: {q.explanation}
                    </p>
                  )}
                  <p className="text-xs text-indigo-700 dark:text-indigo-300">
                    टॉपिक: {q.topic}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
