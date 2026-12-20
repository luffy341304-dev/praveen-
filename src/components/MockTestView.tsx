import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Flag,
  LayoutGrid,
  Loader2,
  Play,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  CHAPTERS,
  DEMO_MOCK_QUESTIONS,
  SUBJECTS,
  SUBJECT_MAP,
} from '../data/syllabus';
import type {
  AppState,
  MockQuestion,
  MockTestAttempt,
  SubjectId,
} from '../types';
import { generateMockTest, getBlueprintContextForSubject } from '../utils/api';

interface MockTestViewProps {
  state: AppState;
  onCompleteAttempt: (attempt: MockTestAttempt) => void;
}

type TestPhase = 'setup' | 'running' | 'result';

export const MockTestView: React.FC<MockTestViewProps> = ({
  state,
  onCompleteAttempt,
}) => {
  const [phase, setPhase] = useState<TestPhase>('setup');
  const [subjectId, setSubjectId] = useState<SubjectId>('science');
  const [testType, setTestType] = useState<'chapter' | 'subject' | 'full'>('chapter');
  const [selectedChapter, setSelectedChapter] = useState<string>('');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Active exam state
  const [testTitle, setTestTitle] = useState('');
  const [isDemoTest, setIsDemoTest] = useState(false);
  const [hasVerifiedBp, setHasVerifiedBp] = useState(false);
  const [questions, setQuestions] = useState<MockQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [marked, setMarked] = useState<Record<number, boolean>>({});
  const [visited, setVisited] = useState<Record<number, boolean>>({ 0: true });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [totalDurationSec, setTotalDurationSec] = useState(0);
  const [lastAttempt, setLastAttempt] = useState<MockTestAttempt | null>(null);

  const subjectChapters = CHAPTERS.filter((c) => c.subjectId === subjectId);
  const hasBlueprint = state.documents.some(
    (d) =>
      d.docType === 'blueprint' &&
      (d.subjectId === subjectId || d.subjectId === 'all')
  );

  // Countdown timer
  useEffect(() => {
    if (phase !== 'running') return;
    if (secondsLeft <= 0) {
      submitExam();
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, secondsLeft]);

  const startSession = (
    title: string,
    qs: MockQuestion[],
    demo: boolean,
    verifiedBp: boolean
  ) => {
    const duration = Math.max(qs.length * 90, 300); // 1.5 min per MCQ
    setTestTitle(title);
    setQuestions(qs);
    setIsDemoTest(demo);
    setHasVerifiedBp(verifiedBp);
    setCurrentIdx(0);
    setAnswers({});
    setMarked({});
    setVisited({ 0: true });
    setPaletteOpen(false);
    setSecondsLeft(duration);
    setTotalDurationSec(duration);
    setPhase('running');
  };

  const handleStartDemo = () => {
    const demoQs = DEMO_MOCK_QUESTIONS[subjectId] || DEMO_MOCK_QUESTIONS.science;
    startSession(
      `${SUBJECT_MAP[subjectId].name} — DEMO अभ्यास टेस्ट`,
      demoQs,
      true,
      false
    );
  };

  const handleGenerateAiTest = async () => {
    setError(null);
    setLoading(true);
    try {
      const ctx = getBlueprintContextForSubject(state.documents, subjectId);
      const chapters =
        testType === 'chapter' && selectedChapter
          ? [selectedChapter]
          : subjectChapters.slice(0, 6).map((c) => c.title);
      const res = await generateMockTest({
        subject: SUBJECT_MAP[subjectId].name,
        chapters,
        testType,
        questionCount,
        blueprintContext: ctx || undefined,
      });
      if (!res.questions.length) {
        throw new Error('AI से प्रश्न प्राप्त नहीं हो सके। कृपया पुनः प्रयास करें।');
      }
      const formatted: MockQuestion[] = res.questions.map((q, i) => ({
        ...q,
        id: `mq-${Date.now()}-${i}`,
        marks: q.marks || 1,
      }));
      startSession(res.title, formatted, false, res.hasBlueprint);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'मॉक टेस्ट तैयार करने में त्रुटि आई।');
    } finally {
      setLoading(false);
    }
  };

  const goToQuestion = (idx: number) => {
    setCurrentIdx(idx);
    setVisited((prev) => ({ ...prev, [idx]: true }));
    setPaletteOpen(false);
  };

  const submitExam = () => {
    if (questions.length === 0) return;
    let score = 0;
    let totalMarks = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let skippedCount = 0;
    const weakSet = new Set<string>();

    const results = questions.map((q, i) => {
      totalMarks += q.marks || 1;
      const sel = answers[i] !== undefined ? answers[i] : null;
      if (sel === null) {
        skippedCount += 1;
        weakSet.add(q.topic || q.chapter);
      } else if (sel === q.correctIndex) {
        score += q.marks || 1;
        correctCount += 1;
      } else {
        wrongCount += 1;
        weakSet.add(q.topic || q.chapter);
      }
      return {
        question: q.question,
        selectedIndex: sel,
        correctIndex: q.correctIndex,
        topic: q.topic || q.chapter,
        chapter: q.chapter,
        explanation: q.explanation,
        options: q.options,
      };
    });

    const attempted = correctCount + wrongCount;
    const accuracy = attempted > 0 ? Math.round((correctCount / attempted) * 100) : 0;

    const attempt: MockTestAttempt = {
      id: `att-${Date.now()}`,
      title: testTitle,
      subjectId,
      testType,
      score,
      totalMarks,
      accuracy,
      correctCount,
      wrongCount,
      skippedCount,
      timeTakenSec: Math.max(0, totalDurationSec - secondsLeft),
      takenAt: new Date().toISOString(),
      weakTopics: Array.from(weakSet).slice(0, 6),
      isDemo: isDemoTest,
      hasVerifiedBlueprint: hasVerifiedBp,
      questionResults: results,
    };

    onCompleteAttempt(attempt);
    setLastAttempt(attempt);
    setPhase('result');
    setPaletteOpen(false);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // --- SETUP SCREEN ---
  if (phase === 'setup') {
    return (
      <div className="space-y-5 animate-fade-in">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            RBSE मॉक टेस्ट प्रणाली
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            टाइमर, प्रश्न पैलेट, स्वचालित जाँच, अंक गणना, सही व्याख्या और कमजोर टॉपिक विश्लेषण।
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          {!hasBlueprint && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-100 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Official 2027 blueprint not uploaded or verified. अभी के टेस्ट अभ्यास हेतु सामान्य MCQ प्रारूप में होंगे।
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                विषय चुनें
              </label>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value as SubjectId);
                  setSelectedChapter('');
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

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                टेस्ट प्रकार
              </label>
              <select
                value={testType}
                onChange={(e) => setTestType(e.target.value as 'chapter' | 'subject' | 'full')}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="chapter">अध्यायवार टेस्ट</option>
                <option value="subject">विषयवार टेस्ट</option>
                <option value="full">पूर्ण सिलेबस अभ्यास</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                अध्याय (वैकल्पिक)
              </label>
              <select
                value={selectedChapter}
                onChange={(e) => setSelectedChapter(e.target.value)}
                disabled={testType !== 'chapter'}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-50"
              >
                <option value="">प्रमुख अध्याय</option>
                {subjectChapters.map((c) => (
                  <option key={c.id} value={c.title}>
                    {c.number}. {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                प्रश्नों की संख्या (AI टेस्ट)
              </label>
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value={5}>5 प्रश्न (7.5 मिनट)</option>
                <option value={10}>10 प्रश्न (15 मिनट)</option>
                <option value={15}>15 प्रश्न (22.5 मिनट)</option>
                <option value={20}>20 प्रश्न (30 मिनट)</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={handleGenerateAiTest}
              disabled={loading}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:opacity-95 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? 'मॉक टेस्ट तैयार हो रहा है...' : 'AI नया मॉक टेस्ट बनाएं'}
            </button>

            <button
              onClick={handleStartDemo}
              className="min-h-[46px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 text-blue-600" />
              DEMO त्वरित टेस्ट (5 प्रश्न)
            </button>
          </div>
        </div>

        {/* Recent Test History */}
        {state.mockAttempts.length > 0 && (
          <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              पिछले मॉक टेस्ट परिणाम
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.mockAttempts.slice(0, 5).map((att) => (
                <div
                  key={att.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {att.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {SUBJECT_MAP[att.subjectId]?.name} · सटीकता {att.accuracy}% ·{' '}
                      {new Date(att.takenAt).toLocaleDateString('hi-IN')}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-bold tabular-nums text-blue-600 dark:text-blue-400">
                      {att.score}/{att.totalMarks}
                    </span>
                    <button
                      onClick={() => {
                        setLastAttempt(att);
                        setPhase('result');
                      }}
                      className="block text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      समीक्षा देखें
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- ACTIVE TEST SCREEN (inspired by user's Mock Test UI attachment) ---
  if (phase === 'running' && questions.length > 0) {
    const q = questions[currentIdx];
    const selectedOpt = answers[currentIdx];
    const isMarked = Boolean(marked[currentIdx]);
    const answeredCount = Object.keys(answers).length;
    const isLast = currentIdx === questions.length - 1;

    return (
      <div className="relative rounded-3xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 overflow-hidden animate-fade-in">
        {/* Test Top Bar */}
        <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/60">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setPhase('setup')}
              className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="बाहर निकलें"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {testTitle}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                प्रश्न {currentIdx + 1} / {questions.length} · उत्तर दिए: {answeredCount}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`px-3 py-1.5 rounded-full font-mono text-xs sm:text-sm font-bold tabular-nums inline-flex items-center gap-1.5 ${
                secondsLeft < 60
                  ? 'bg-red-600 text-white'
                  : 'bg-blue-600 text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {formatTimer(secondsLeft)}
            </div>
            <button
              onClick={() => setPaletteOpen(true)}
              className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
              aria-label="प्रश्न पैलेट खोलें"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Question Body */}
        <div className="p-5 sm:p-7 space-y-5 min-h-[360px]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{q.chapter}</span>
            <span className="tabular-nums">अंक: {q.marks || 1}</span>
          </div>

          <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-relaxed">
            {currentIdx + 1}) {q.question}
          </h2>

          <div className="space-y-3">
            {q.options.map((opt, oi) => {
              const isSelected = selectedOpt === oi;
              return (
                <button
                  key={oi}
                  onClick={() => setAnswers((prev) => ({ ...prev, [currentIdx]: oi }))}
                  className={`w-full text-left min-h-[54px] px-4 py-3 rounded-2xl border-2 transition-all flex items-center gap-3.5 cursor-pointer ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100'
                      : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/50 hover:border-blue-400 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border ${
                      isSelected
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {String.fromCharCode(65 + oi)}
                  </span>
                  <span className="text-[15px] leading-snug">{opt}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mark for Review Amber Bar */}
        <div className="px-4 sm:px-6 pb-3">
          <button
            onClick={() =>
              setMarked((prev) => ({ ...prev, [currentIdx]: !prev[currentIdx] }))
            }
            className={`w-full min-h-[44px] rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              isMarked
                ? 'bg-amber-600 text-white'
                : 'bg-amber-400 hover:bg-amber-500 text-amber-950'
            }`}
          >
            <Flag className="w-4 h-4" />
            {isMarked ? 'समीक्षा के लिए चिह्नित (हटाएँ)' : 'समीक्षा के लिए चिह्नित करें'}
          </button>
        </div>

        {/* Footer Navigation Buttons */}
        <div className="px-4 sm:px-6 py-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 grid grid-cols-3 gap-2.5">
          <button
            onClick={() => goToQuestion(Math.max(0, currentIdx - 1))}
            disabled={currentIdx === 0}
            className="min-h-[44px] rounded-xl bg-slate-800 dark:bg-slate-700 text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
          >
            पिछला
          </button>
          <button
            onClick={() => {
              setAnswers((prev) => {
                const next = { ...prev };
                delete next[currentIdx];
                return next;
              });
              if (!isLast) goToQuestion(currentIdx + 1);
            }}
            className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-sm font-semibold cursor-pointer"
          >
            छोड़ें
          </button>
          {isLast ? (
            <button
              onClick={submitExam}
              className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
            >
              जमा करें
            </button>
          ) : (
            <button
              onClick={() => goToQuestion(Math.min(questions.length - 1, currentIdx + 1))}
              className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
            >
              अगला
            </button>
          )}
        </div>

        {/* Slide-over Question Palette Drawer */}
        {paletteOpen && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs">
            <div className="w-80 max-w-[88vw] bg-white dark:bg-[#131A30] h-full p-5 flex flex-col justify-between shadow-2xl">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      प्रश्न पैलेट
                    </h3>
                    <p className="text-xs text-slate-500 tabular-nums">
                      कुल: {questions.length} · उत्तर दिए: {answeredCount}
                    </p>
                  </div>
                  <button
                    onClick={() => setPaletteOpen(false)}
                    className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                    aria-label="बंद करें"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-5 gap-2.5">
                  {questions.map((_, i) => {
                    const isAns = answers[i] !== undefined;
                    const isMrk = Boolean(marked[i]);
                    const isVis = Boolean(visited[i]);
                    let cls =
                      'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300';
                    if (isMrk) {
                      cls = 'bg-amber-400 border-amber-500 text-amber-950';
                    } else if (isAns) {
                      cls = 'bg-emerald-600 border-emerald-600 text-white';
                    } else if (isVis) {
                      cls = 'bg-red-600 border-red-600 text-white';
                    }
                    return (
                      <button
                        key={i}
                        onClick={() => goToQuestion(i)}
                        className={`h-10 w-10 rounded-full border text-sm font-bold tabular-nums flex items-center justify-center cursor-pointer ${cls} ${
                          i === currentIdx ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-[#131A30]' : ''
                        }`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
                    उत्तर दिया
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-red-600 inline-block" />
                    उत्तर नहीं
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" />
                    समीक्षा हेतु
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full border border-slate-400 inline-block" />
                    नहीं देखा
                  </div>
                </div>

                <button
                  onClick={submitExam}
                  className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
                >
                  टेस्ट समाप्त कर जमा करें
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- RESULT & REVIEW SCREEN ---
  if (phase === 'result' && lastAttempt) {
    const pct = lastAttempt.totalMarks
      ? Math.round((lastAttempt.score / lastAttempt.totalMarks) * 100)
      : 0;
    return (
      <div className="space-y-5 animate-fade-in">
        <div className="rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 text-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-blue-100">
                {lastAttempt.isDemo ? 'DEMO अभ्यास परिणाम' : 'मॉक टेस्ट परिणाम'} ·{' '}
                {SUBJECT_MAP[lastAttempt.subjectId].name}
              </p>
              <h1 className="text-2xl font-bold mt-0.5">{lastAttempt.title}</h1>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-4xl font-bold tabular-nums">
                {lastAttempt.score}/{lastAttempt.totalMarks}
              </p>
              <p className="text-sm text-blue-100 tabular-nums">{pct}% अंक</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-xl bg-white/15 p-3">
              <p className="text-xs text-blue-100">सटीकता</p>
              <p className="text-lg font-bold tabular-nums">{lastAttempt.accuracy}%</p>
            </div>
            <div className="rounded-xl bg-white/15 p-3">
              <p className="text-xs text-blue-100">सही</p>
              <p className="text-lg font-bold tabular-nums">{lastAttempt.correctCount}</p>
            </div>
            <div className="rounded-xl bg-white/15 p-3">
              <p className="text-xs text-blue-100">गलत</p>
              <p className="text-lg font-bold tabular-nums">{lastAttempt.wrongCount}</p>
            </div>
            <div className="rounded-xl bg-white/15 p-3">
              <p className="text-xs text-blue-100">लगा समय</p>
              <p className="text-lg font-bold tabular-nums">
                {formatTimer(lastAttempt.timeTakenSec)}
              </p>
            </div>
          </div>
        </div>

        {lastAttempt.weakTopics.length > 0 && (
          <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 p-4">
            <h2 className="text-sm font-bold text-amber-950 dark:text-amber-100">
              रिवीज़न हेतु पहचाने गए कमजोर टॉपिक
            </h2>
            <p className="text-xs text-amber-900 dark:text-amber-200 mt-1">
              {lastAttempt.weakTopics.join(' · ')}
            </p>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              विस्तृत उत्तर समीक्षा
            </h2>
            <button
              onClick={() => setPhase('setup')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              नया टेस्ट दें
            </button>
          </div>

          {lastAttempt.questionResults.map((res, idx) => {
            const isCorrect = res.selectedIndex === res.correctIndex;
            const isSkipped = res.selectedIndex === null;
            return (
              <div
                key={idx}
                className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-relaxed">
                    {idx + 1}. {res.question}
                  </p>
                  {isCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  आपका उत्तर:{' '}
                  <strong className={isCorrect ? 'text-emerald-600' : 'text-red-600'}>
                    {isSkipped ? 'छोड़ा गया' : res.options[res.selectedIndex!]}
                  </strong>{' '}
                  · सही उत्तर:{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {res.options[res.correctIndex]}
                  </strong>
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 rounded-lg p-3 leading-relaxed">
                  व्याख्या: {res.explanation}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return null;
};
