import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileCheck2,
  KeyRound,
  Loader2,
  Play,
  Printer,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { AnswerKeyEntry, GeneratedPaperRecord } from '../../types';
import { regenerateAnswerKeyApi } from '../../utils/api';
import {
  downloadAnswerKeyPdf,
  downloadBothPdfs,
  downloadQuestionPaperPdf,
  printPaper,
} from '../../utils/paperPdf';

interface PaperPreviewAndPdfProps {
  paper: GeneratedPaperRecord;
  onBack?: () => void;
  onStartExam: (paper: GeneratedPaperRecord) => void;
  onUpdatePaper?: (paper: GeneratedPaperRecord) => void;
}

export const PaperPreviewAndPdf: React.FC<PaperPreviewAndPdfProps> = ({
  paper,
  onBack,
  onStartExam,
  onUpdatePaper,
}) => {
  const [viewMode, setViewMode] = useState<'paper' | 'answer_key'>('paper');
  const [showChecks, setShowChecks] = useState(true);
  const [regenLoading, setRegenLoading] = useState(false);
  const [regenMsg, setRegenMsg] = useState<string | null>(null);

  const isEn = paper.medium === 'en';
  const orLabel = isEn ? 'OR' : 'अथवा';

  const handleRegenerateKey = async () => {
    setRegenLoading(true);
    setRegenMsg(null);
    try {
      const flatQuestions = paper.sections.flatMap((s) =>
        s.questions.map((q) => ({
          number: q.number,
          type: q.type,
          question: q.question,
          options: q.options,
          marks: q.marks,
        }))
      );
      const res = await regenerateAnswerKeyApi({
        subjectName: paper.subjectName,
        medium: paper.medium,
        questions: flatQuestions,
      });
      const updatedKey: AnswerKeyEntry[] = flatQuestions.map((q) => {
        const match = res.answerKey.find((a) => a.questionNumber === q.number);
        const origQ = paper.sections.flatMap((s) => s.questions).find((x) => x.number === q.number);
        return {
          questionId: origQ?.id || `q_${q.number}`,
          questionNumber: q.number,
          correctOptionIndex: match?.correctOptionIndex,
          correctAnswer: match?.correctAnswer || '',
          detailedSolution: match?.detailedSolution || '',
          markingPoints: Array.isArray(match?.markingPoints) ? match.markingPoints : [],
          alternativeAcceptable: match?.alternativeAcceptable,
          marks: q.marks,
          sourceType: 'ai_suggested',
        };
      });
      const nextPaper: GeneratedPaperRecord = { ...paper, answerKey: updatedKey };
      onUpdatePaper?.(nextPaper);
      setRegenMsg('उत्तर कुंजी एवं सुझावित अंक विभाजन सफलतापूर्वक पुनः तैयार हो गए।');
    } catch (err) {
      setRegenMsg(err instanceof Error ? err.message : 'उत्तर कुंजी तैयार करने में समस्या आई।');
    } finally {
      setRegenLoading(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Action & Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A30] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              वापस
            </button>
          )}
          <span
            className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
              paper.validation.compliant
                ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300'
            }`}
          >
            {paper.validation.compliant ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
            {paper.paperMode === 'full_board_model'
              ? paper.validation.compliant
                ? 'Blueprint-सत्यापित'
                : 'सत्यापन असफल (अप्रकाशनीय)'
              : paper.validation.compliant
              ? 'मानक अभ्यास पेपर'
              : 'समीक्षा आवश्यक'}
          </span>
        </div>

        <button
          onClick={() => onStartExam(paper)}
          className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
        >
          <Play className="w-4 h-4" />
          समयबद्ध परीक्षा मोड शुरू करें
        </button>
      </div>

      {/* PDF Export Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center gap-2">
        <button
          onClick={() => downloadQuestionPaperPdf(paper)}
          className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Download Question Paper PDF
        </button>
        <button
          onClick={() => downloadAnswerKeyPdf(paper)}
          className="min-h-[40px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5" />
          Download Answer Key PDF
        </button>
        <button
          onClick={() => downloadBothPdfs(paper)}
          className="min-h-[40px] px-3.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <FileCheck2 className="w-3.5 h-3.5" />
          Download Both PDFs
        </button>
        <button
          onClick={() => printPaper(paper)}
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Printer className="w-3.5 h-3.5" />
          Print Paper
        </button>
      </div>

      {/* Strict 9-Point Validation Panel */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A30] overflow-hidden">
        <button
          onClick={() => setShowChecks((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {paper.validation.compliant ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {paper.paperMode === 'full_board_model'
                  ? '9-सूत्रीय आधिकारिक Blueprint सत्यापन रिपोर्ट'
                  : 'अभ्यास पेपर सत्यापन रिपोर्ट'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {paper.validation.summary}
              </p>
            </div>
          </div>
          {showChecks ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>
        {showChecks && (
          <div className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            {paper.validation.checks.map((chk) => (
              <div
                key={chk.id}
                className={`rounded-xl border p-2.5 text-xs ${
                  chk.passed
                    ? 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20'
                    : chk.required
                    ? 'border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30'
                    : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20'
                }`}
              >
                <div className="flex items-start gap-2">
                  {chk.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        chk.required ? 'text-red-600' : 'text-amber-600'
                      }`}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {chk.label}
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 mt-0.5">{chk.detail}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mode Switch: Separate Question Paper vs Answer Key */}
      <div className="inline-flex rounded-xl p-1 bg-slate-200/70 dark:bg-slate-800 gap-1">
        <button
          onClick={() => setViewMode('paper')}
          className={`min-h-[40px] px-4 rounded-lg text-xs font-bold cursor-pointer transition-all ${
            viewMode === 'paper'
              ? 'bg-white dark:bg-[#131A30] text-blue-700 dark:text-blue-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          प्रश्न-पत्र (Question Paper)
        </button>
        <button
          onClick={() => setViewMode('answer_key')}
          className={`min-h-[40px] px-4 rounded-lg text-xs font-bold cursor-pointer transition-all ${
            viewMode === 'answer_key'
              ? 'bg-white dark:bg-[#131A30] text-indigo-700 dark:text-indigo-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          अलग उत्तर कुंजी (Answer Key)
        </button>
      </div>

      {/* RBSE-Style Question Paper View */}
      {viewMode === 'paper' ? (
        <article className="rounded-2xl bg-white dark:bg-[#131A30] border-2 border-blue-900/20 dark:border-blue-500/30 p-5 sm:p-8 shadow-sm space-y-6">
          {/* Board Header */}
          <header className="border-2 border-blue-900/80 dark:border-blue-400/50 rounded-xl p-4 sm:p-5 text-center space-y-2">
            <p className="text-[11px] font-bold tracking-wider text-slate-500 dark:text-slate-400 uppercase">
              {isEn
                ? 'PRACTICE EXAMINATION PAPER · RBSE PATTERN'
                : 'अभ्यास परीक्षा प्रश्न-पत्र · राजस्थान माध्यमिक शिक्षा बोर्ड (RBSE)'}
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold text-blue-900 dark:text-blue-300">
              {isEn ? 'BOARD OF SECONDARY EDUCATION RAJASTHAN' : 'माध्यमिक शिक्षा बोर्ड, राजस्थान'}
            </h2>
            <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {paper.title}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-xs text-left border-t border-slate-200 dark:border-slate-700 pt-3 mt-2 text-slate-700 dark:text-slate-200">
              <div>
                <strong>{isEn ? 'Class' : 'कक्षा'}:</strong> 10
              </div>
              <div>
                <strong>{isEn ? 'Subject' : 'विषय'}:</strong> {paper.subjectName}
                {paper.subjectCode ? ` (${paper.subjectCode})` : ''}
              </div>
              <div>
                <strong>{isEn ? 'Session' : 'सत्र'}:</strong> {paper.session}
              </div>
              <div>
                <strong>{isEn ? 'Medium' : 'माध्यम'}:</strong> {isEn ? 'English' : 'हिंदी'}
              </div>
              <div>
                <strong>{isEn ? 'Time' : 'समय'}:</strong> {paper.durationLabel}
              </div>
              <div>
                <strong>{isEn ? 'Max Marks' : 'पूर्णांक'}:</strong> {paper.totalMarks}
              </div>
            </div>
            <div className="rounded-lg bg-slate-100 dark:bg-slate-900/70 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 mt-2">
              स्रोत: <strong>{paper.sourceDocumentName}</strong> · सत्र: {paper.session} · स्थिति:{' '}
              <strong>
                {paper.sourceVerificationStatus === 'verified'
                  ? 'सत्यापित आधिकारिक Blueprint'
                  : 'अभ्यास मोड'}
              </strong>{' '}
              · अद्यतन: {paper.sourceLastUpdated}
            </div>
          </header>

          {/* General Instructions */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 text-xs sm:text-sm space-y-1.5 bg-slate-50/70 dark:bg-slate-900/40">
            <h3 className="font-bold text-slate-900 dark:text-white">
              {isEn ? 'General Instructions:' : 'परीक्षार्थियों के लिए सामान्य निर्देश:'}
            </h3>
            <ol className="list-decimal pl-5 space-y-1 text-slate-700 dark:text-slate-300">
              {paper.generalInstructions.map((inst, i) => (
                <li key={i}>{inst}</li>
              ))}
            </ol>
          </div>

          {/* Sections */}
          <div className="space-y-6">
            {paper.sections.map((sec) => (
              <section key={sec.code} className="space-y-3">
                <div className="flex items-center justify-between gap-2 bg-indigo-50 dark:bg-indigo-950/50 border-l-4 border-blue-800 dark:border-blue-400 px-3.5 py-2 rounded-r-lg">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {sec.code} — {sec.title}
                  </h3>
                  <span className="text-xs font-bold text-blue-800 dark:text-blue-300 whitespace-nowrap">
                    ({sec.totalMarks} {isEn ? 'Marks' : 'अंक'})
                  </span>
                </div>
                {sec.instructions && (
                  <p className="text-xs italic text-slate-500 dark:text-slate-400 px-1">
                    {sec.instructions}
                  </p>
                )}
                <div className="divide-y divide-dashed divide-slate-200 dark:divide-slate-800">
                  {sec.questions.map((q) => (
                    <div key={q.id} className="py-3.5 space-y-2">
                      {q.casePassage && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          <span className="font-bold text-slate-900 dark:text-white block mb-1">
                            {isEn ? 'Case / Source Passage:' : 'संदर्भ / गद्यांश:'}
                          </span>
                          {q.casePassage}
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-4">
                        <p className="text-sm sm:text-[15px] text-slate-900 dark:text-slate-100 leading-relaxed flex-1">
                          <strong className="mr-1.5">{q.number}.</strong>
                          {q.question}
                        </p>
                        <span className="text-xs sm:text-sm font-bold text-blue-800 dark:text-blue-300 tabular-nums shrink-0 min-w-[34px] text-right">
                          {q.marks}
                        </span>
                      </div>
                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                          {q.options.map((opt, oi) => (
                            <div key={oi}>
                              <span className="font-semibold">({String.fromCharCode(65 + oi)})</span>{' '}
                              {opt}
                            </div>
                          ))}
                        </div>
                      )}
                      {q.diagramHint && (
                        <p className="pl-5 text-xs italic text-slate-500 dark:text-slate-400">
                          [{isEn ? 'Diagram Hint' : 'चित्र संकेत'}: {q.diagramHint}]
                        </p>
                      )}
                      {q.orAlternative && (
                        <div className="pl-4 pt-1 space-y-1.5">
                          <p className="text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                            — {orLabel} —
                          </p>
                          <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                            {q.orAlternative}
                          </p>
                          {q.orAlternativeOptions && q.orAlternativeOptions.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                              {q.orAlternativeOptions.map((opt, oi) => (
                                <div key={oi}>
                                  <span className="font-semibold">
                                    ({String.fromCharCode(65 + oi)})
                                  </span>{' '}
                                  {opt}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <div className="border-t-2 border-slate-200 dark:border-slate-700 pt-4 text-center text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {paper.disclaimer}
          </div>
        </article>
      ) : (
        /* Separate Answer Key View */
        <article className="rounded-2xl bg-white dark:bg-[#131A30] border-2 border-indigo-900/20 dark:border-indigo-500/30 p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <p className="text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase">
                अलग उत्तर कुंजी एवं सुझावित अंक विभाजन
              </p>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                {paper.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                नोट: नीचे दिए गए अंक विभाजन बिंदु AI-सुझावित अभ्यास मार्गदर्शन हैं; ये आधिकारिक RBSE उत्तर कुंजी से भिन्न हो सकते हैं।
              </p>
            </div>
            <button
              onClick={handleRegenerateKey}
              disabled={regenLoading}
              className="min-h-[38px] px-3.5 rounded-xl border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {regenLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              उत्तर कुंजी पुनः तैयार करें
            </button>
          </div>

          {regenMsg && (
            <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 p-3 text-xs text-indigo-900 dark:text-indigo-100">
              {regenMsg}
            </div>
          )}

          <div className="space-y-3">
            {paper.answerKey.map((ak) => (
              <div
                key={ak.questionId}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 bg-slate-50/50 dark:bg-slate-900/30"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800 pb-2">
                  <span className="text-sm font-bold text-blue-900 dark:text-blue-300">
                    {isEn ? 'Question' : 'प्रश्न'} {ak.questionNumber}
                  </span>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300">
                    {ak.marks} {isEn ? 'Marks' : 'अंक'} ·{' '}
                    {ak.sourceType === 'official_reference'
                      ? 'आधिकारिक संदर्भ'
                      : 'AI-सुझावित अंक विभाजन'}
                  </span>
                </div>
                <p className="text-sm text-slate-900 dark:text-slate-100">
                  <strong>{isEn ? 'Correct Answer:' : 'सही उत्तर:'}</strong>{' '}
                  {typeof ak.correctOptionIndex === 'number'
                    ? `(${String.fromCharCode(65 + ak.correctOptionIndex)}) `
                    : ''}
                  {ak.correctAnswer}
                </p>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                  <strong>{isEn ? 'Detailed Solution:' : 'विस्तृत हल / व्याख्या:'}</strong>{' '}
                  {ak.detailedSolution}
                </p>
                {ak.markingPoints.length > 0 && (
                  <div className="text-xs text-slate-700 dark:text-slate-300">
                    <strong>{isEn ? 'Marking Points:' : 'मुख्य अंक बिंदु:'}</strong>
                    <ul className="list-disc pl-5 mt-1 space-y-0.5">
                      {ak.markingPoints.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {ak.alternativeAcceptable && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">
                    <strong>वैकल्पिक स्वीकार्य उत्तर:</strong> {ak.alternativeAcceptable}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="border-t-2 border-slate-200 dark:border-slate-700 pt-4 text-center text-xs text-slate-600 dark:text-slate-400">
            {paper.disclaimer}
          </div>
        </article>
      )}
    </div>
  );
};
