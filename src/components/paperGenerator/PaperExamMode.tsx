import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  Save,
  Send,
  XCircle,
} from 'lucide-react';
import { savePaperAttemptCloud } from '../../firebase/paperService';
import type {
  GeneratedPaperQuestion,
  GeneratedPaperRecord,
  PaperAttemptAnswer,
  PaperAttemptRecord,
} from '../../types';

interface PaperExamModeProps {
  uid: string;
  paper: GeneratedPaperRecord;
  existingAttempt?: PaperAttemptRecord | null;
  onExit: () => void;
  onAttemptSaved: (attempt: PaperAttemptRecord) => void;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h > 0 ? `${String(h).padStart(2, '0')}:` : ''}${String(m).padStart(2, '0')}:${String(
    r
  ).padStart(2, '0')}`;
}

export const PaperExamMode: React.FC<PaperExamModeProps> = ({
  uid,
  paper,
  existingAttempt,
  onExit,
  onAttemptSaved,
}) => {
  const totalSec = Math.max(60, (paper.durationMinutes || 60) * 60);
  const allQuestions: GeneratedPaperQuestion[] = useMemo(
    () => paper.sections.flatMap((s) => s.questions),
    [paper]
  );

  const [attemptId] = useState<string>(
    () => existingAttempt?.id || `att_${paper.id}_${Date.now()}`
  );
  const [isPersisted, setIsPersisted] = useState<boolean>(Boolean(existingAttempt));
  const [status, setStatus] = useState<'in_progress' | 'submitted'>(
    existingAttempt?.status || 'in_progress'
  );
  const [answers, setAnswers] = useState<Record<string, PaperAttemptAnswer>>(
    existingAttempt?.answers || {}
  );
  const [remainingSec, setRemainingSec] = useState<number>(
    existingAttempt ? existingAttempt.remainingSec : totalSec
  );
  const [elapsedSec, setElapsedSec] = useState<number>(existingAttempt?.elapsedSec || 0);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [resultRecord, setResultRecord] = useState<PaperAttemptRecord | null>(
    existingAttempt?.status === 'submitted' ? existingAttempt : null
  );

  useEffect(() => {
    if (status !== 'in_progress') return;
    const timer = setInterval(() => {
      setRemainingSec((r) => Math.max(0, r - 1));
      setElapsedSec((e) => e + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  const computeEvaluation = (nextStatus: 'in_progress' | 'submitted'): PaperAttemptRecord => {
    let mcqCorrect = 0;
    let mcqTotal = 0;
    let mcqScore = 0;
    const chMap = new Map<
      string,
      { chapter: string; totalQuestions: number; mcqTotal: number; mcqCorrect: number }
    >();

    allQuestions.forEach((q) => {
      const ch = q.chapter || 'सामान्य';
      const entry = chMap.get(ch) || {
        chapter: ch,
        totalQuestions: 0,
        mcqTotal: 0,
        mcqCorrect: 0,
      };
      entry.totalQuestions += 1;

      const isMcq = q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0;
      if (isMcq) {
        mcqTotal += 1;
        entry.mcqTotal += 1;
        const ak = paper.answerKey.find((k) => k.questionId === q.id || k.questionNumber === q.number);
        const selected = answers[q.id]?.mcqIndex;
        if (
          typeof ak?.correctOptionIndex === 'number' &&
          typeof selected === 'number' &&
          selected === ak.correctOptionIndex
        ) {
          mcqCorrect += 1;
          mcqScore += Number(q.marks) || 0;
          entry.mcqCorrect += 1;
        }
      }
      chMap.set(ch, entry);
    });

    const chapterBreakdown = Array.from(chMap.values());
    const weakChapters = chapterBreakdown
      .filter((c) => c.mcqTotal > 0 && c.mcqCorrect / c.mcqTotal < 0.6)
      .map((c) => c.chapter);

    return {
      id: attemptId,
      ownerId: uid,
      paperId: paper.id,
      paperTitle: paper.title,
      subjectId: paper.subjectId,
      medium: paper.medium,
      status: nextStatus,
      answers,
      elapsedSec,
      remainingSec,
      mcqCorrect,
      mcqTotal,
      mcqScore,
      totalMarks: paper.totalMarks,
      weakChapters,
      chapterBreakdown,
      startedAtStr: existingAttempt?.startedAtStr || new Date().toISOString(),
      submittedAtStr: nextStatus === 'submitted' ? new Date().toISOString() : undefined,
    };
  };

  const handleSaveProgress = async () => {
    if (status !== 'in_progress') return;
    setSaving(true);
    setMsg(null);
    try {
      const record = computeEvaluation('in_progress');
      await savePaperAttemptCloud(uid, record, isPersisted);
      setIsPersisted(true);
      onAttemptSaved(record);
      setMsg('आपकी प्रगति सुरक्षित रूप से सहेजी गई। आप बाद में यहीं से जारी रख सकते हैं।');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'प्रगति सहेजने में त्रुटि आई।');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (status !== 'in_progress') return;
    setSubmitting(true);
    setMsg(null);
    try {
      const record = computeEvaluation('submitted');
      await savePaperAttemptCloud(uid, record, isPersisted);
      setIsPersisted(true);
      setStatus('submitted');
      setResultRecord(record);
      onAttemptSaved(record);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'पेपर जमा करने में समस्या आई।');
    } finally {
      setSubmitting(false);
    }
  };

  const answeredCount = allQuestions.filter((q) => {
    const a = answers[q.id];
    return typeof a?.mcqIndex === 'number' || Boolean(a?.descriptiveText?.trim());
  }).length;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Sticky Exam Status Bar */}
      <div className="sticky top-14 z-20 rounded-2xl bg-white/95 dark:bg-[#131A30]/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onExit}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            बाहर
          </button>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              {status === 'submitted' ? 'परीक्षा परिणाम व समीक्षा' : paper.title}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              उत्तर दिए: {answeredCount} / {allQuestions.length} · पूर्णांक: {paper.totalMarks}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1.5 rounded-xl text-xs font-bold tabular-nums inline-flex items-center gap-1.5 ${
              remainingSec < 300 && status === 'in_progress'
                ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {status === 'submitted' ? `समय: ${formatTimer(elapsedSec)}` : formatTimer(remainingSec)}
          </span>
          {status === 'in_progress' && (
            <>
              <button
                onClick={handleSaveProgress}
                disabled={saving}
                className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                सहेजें
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                जमा करें
              </button>
            </>
          )}
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 p-3 text-xs text-blue-900 dark:text-blue-100">
          {msg}
        </div>
      )}

      {/* Post-submission Summary */}
      {status === 'submitted' && resultRecord && (
        <div className="rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 text-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-blue-100">परीक्षा जमा हो चुकी है (लॉक)</p>
              <h3 className="text-xl sm:text-2xl font-bold mt-0.5">
                MCQ स्कोर: {resultRecord.mcqCorrect} / {resultRecord.mcqTotal} ({resultRecord.mcqScore}{' '}
                अंक)
              </h3>
              <p className="text-xs text-blue-100 mt-1">
                वर्णनात्मक प्रश्नों के उत्तर नीचे सुझावित उत्तर कुंजी से स्वयं मिलान करें।
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-blue-100">लिया गया समय</p>
              <p className="text-lg font-bold tabular-nums">{formatTimer(resultRecord.elapsedSec)}</p>
            </div>
          </div>
          {resultRecord.weakChapters.length > 0 && (
            <div className="rounded-xl bg-white/15 p-3 text-xs">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-300" />
                दोहराव योग्य कमजोर अध्याय (Weak Chapters):
              </p>
              <p className="mt-1">{resultRecord.weakChapters.join(' · ')}</p>
            </div>
          )}
        </div>
      )}

      {/* Questions List (No answer key leaked while in_progress!) */}
      <div className="space-y-4">
        {allQuestions.map((q) => {
          const userAns = answers[q.id] || {};
          const ak =
            status === 'submitted'
              ? paper.answerKey.find((k) => k.questionId === q.id || k.questionNumber === q.number)
              : undefined;
          const isMcq = q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0;
          const isCorrect =
            status === 'submitted' &&
            isMcq &&
            typeof ak?.correctOptionIndex === 'number' &&
            userAns.mcqIndex === ak.correctOptionIndex;

          return (
            <div
              key={q.id}
              className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3"
            >
              {q.casePassage && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  {q.casePassage}
                </div>
              )}
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm sm:text-[15px] font-medium text-slate-900 dark:text-white leading-relaxed">
                  <strong className="mr-1.5">{q.number}.</strong>
                  {q.question}
                </p>
                <span className="text-xs font-bold text-blue-700 dark:text-blue-300 whitespace-nowrap">
                  {q.marks} अंक
                </span>
              </div>

              {q.orAlternative && (
                <p className="text-xs text-slate-500 dark:text-slate-400 border-l-2 border-indigo-400 pl-3">
                  <strong>अथवा:</strong> {q.orAlternative}
                </p>
              )}

              {isMcq ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options!.map((opt, oi) => {
                    const selected = userAns.mcqIndex === oi;
                    const rightOpt = status === 'submitted' && ak?.correctOptionIndex === oi;
                    const wrongPicked = status === 'submitted' && selected && !rightOpt;
                    return (
                      <button
                        key={oi}
                        disabled={status === 'submitted'}
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.id]: { ...prev[q.id], mcqIndex: oi },
                          }))
                        }
                        className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer disabled:cursor-default ${
                          rightOpt
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 font-semibold'
                            : wrongPicked
                            ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-100'
                            : selected
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 hover:border-blue-400'
                        }`}
                      >
                        <span className="font-bold shrink-0">({String.fromCharCode(65 + oi)})</span>
                        <span className="flex-1">{opt}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <textarea
                  rows={q.marks >= 4 ? 5 : 3}
                  disabled={status === 'submitted'}
                  value={userAns.descriptiveText || ''}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [q.id]: { ...prev[q.id], descriptiveText: e.target.value },
                    }))
                  }
                  placeholder="अपना उत्तर यहाँ लिखें (यदि 'अथवा' प्रश्न चुन रहे हैं तो पहले 'अथवा' लिखें)..."
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm disabled:opacity-75"
                />
              )}

              {/* Post-submission Feedback */}
              {status === 'submitted' && ak && (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/70 dark:bg-indigo-950/30 p-3 text-xs space-y-1">
                  <p className="font-bold flex items-center gap-1.5 text-indigo-900 dark:text-indigo-200">
                    {isMcq ? (
                      isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600" />
                      )
                    ) : null}
                    सुझावित उत्तर: {ak.correctAnswer}
                  </p>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {ak.detailedSolution}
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
