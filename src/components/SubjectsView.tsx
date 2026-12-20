import React, { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  HelpCircle,
  Loader2,
  Printer,
  Download,
  BookOpenCheck,
  AlertCircle,
} from 'lucide-react';
import { CHAPTERS, SUBJECTS, SUBJECT_MAP } from '../data/syllabus';
import type {
  AppState,
  Chapter,
  ChapterProgress,
  ChapterStatus,
  SavedNote,
  SubjectId,
} from '../types';
import { generateRevisionNotes, getBlueprintContextForSubject } from '../utils/api';
import { downloadTextFile, printHindiNoteAsPdf } from '../utils/storage';
import { RichText } from './RichText';

interface SubjectsViewProps {
  state: AppState;
  selectedSubject: SubjectId;
  onSelectSubject: (id: SubjectId) => void;
  onUpdateChapterProgress: (chapterId: string, patch: Partial<ChapterProgress>) => void;
  onOpenTeacher: (subjectId: SubjectId, chapterTitle: string, prompt?: string) => void;
  onOpenQuestions: (subjectId: SubjectId, chapterTitle: string) => void;
  onSaveNote: (note: SavedNote) => void;
}

const STATUS_OPTIONS: Array<{ value: ChapterStatus; label: string; color: string }> = [
  { value: 'not_started', label: 'शुरू नहीं', color: 'text-slate-600 dark:text-slate-400' },
  { value: 'in_progress', label: 'पढ़ रहे हैं', color: 'text-blue-700 dark:text-blue-300' },
  { value: 'needs_revision', label: 'रिवीज़न चाहिए', color: 'text-amber-700 dark:text-amber-300' },
  { value: 'completed', label: 'पूर्ण', color: 'text-emerald-700 dark:text-emerald-300' },
];

export const SubjectsView: React.FC<SubjectsViewProps> = ({
  state,
  selectedSubject,
  onSelectSubject,
  onUpdateChapterProgress,
  onOpenTeacher,
  onOpenQuestions,
  onSaveNote,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [generatingNoteFor, setGeneratingNoteFor] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [activeNote, setActiveNote] = useState<SavedNote | null>(null);

  const visibleSubjects = SUBJECTS.filter(
    (s) => !s.optional || state.profile.includeSanskrit || selectedSubject === 'sanskrit'
  );
  const currentSubject = SUBJECT_MAP[selectedSubject];
  const chapters = CHAPTERS.filter((c) => c.subjectId === selectedSubject);
  const completedCount = chapters.filter(
    (c) => state.chapterProgress[c.id]?.status === 'completed'
  ).length;
  const pct = chapters.length ? Math.round((completedCount / chapters.length) * 100) : 0;

  const hasBlueprint = state.documents.some(
    (d) =>
      d.docType === 'blueprint' &&
      (d.subjectId === selectedSubject || d.subjectId === 'all')
  );

  const handleCreateNotes = async (chapter: Chapter) => {
    setNoteError(null);
    setGeneratingNoteFor(chapter.id);
    try {
      const ctx = getBlueprintContextForSubject(state.documents, chapter.subjectId);
      const res = await generateRevisionNotes({
        subject: currentSubject.name,
        chapter: chapter.title,
        context: ctx || undefined,
      });
      const note: SavedNote = {
        id: `note-${Date.now()}`,
        subjectId: chapter.subjectId,
        chapterTitle: chapter.title,
        title: `${currentSubject.name} — अध्याय ${chapter.number}: ${chapter.title}`,
        content: res.notes,
        createdAt: new Date().toISOString(),
        sourceLabel: ctx ? 'अपलोड दस्तावेज़ + AI नोट्स' : 'AI रिवीज़न नोट्स',
      };
      onSaveNote(note);
      setActiveNote(note);
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'नोट्स तैयार करने में त्रुटि आई।');
    } finally {
      setGeneratingNoteFor(null);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Subject Selector Bar */}
      <div className="flex flex-col gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            विषय और अध्यायवार तैयारी
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            अध्याय चुनें, प्रगति अपडेट करें, AI गुरु जी से समझें या तुरंत रिवीज़न नोट्स PDF बनाएं।
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {visibleSubjects.map((sub) => {
            const active = sub.id === selectedSubject;
            return (
              <button
                key={sub.id}
                onClick={() => {
                  onSelectSubject(sub.id);
                  setExpandedId(null);
                }}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-sm'
                    : 'bg-white dark:bg-[#131A30] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-blue-400'
                }`}
              >
                {sub.name}
                {sub.optional ? ' (वैकल्पिक)' : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Subject Header Summary */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              कक्षा 10 · {currentSubject.englishName} · पाठ्यपुस्तक आधारित सूची
            </p>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              {currentSubject.name}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {currentSubject.description}
            </p>
          </div>
          <div className="sm:text-right shrink-0">
            <p className="text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
              {pct}%
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {completedCount} / {chapters.length} अध्याय पूर्ण
            </p>
          </div>
        </div>
        <div className="mt-4 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${pct}%`,
              background: `linear-gradient(90deg, ${currentSubject.accentFrom}, ${currentSubject.accentTo})`,
            }}
          />
        </div>
        {!hasBlueprint && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            Official 2027 blueprint not uploaded or verified. (इस विषय का आधिकारिक 2027 ब्लूप्रिंट अभी अपलोड नहीं है।)
          </p>
        )}
      </div>

      {noteError && (
        <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-800 dark:text-red-200">
          {noteError}
        </div>
      )}

      {/* Generated Note Reader Modal / Inline Panel */}
      {activeNote && (
        <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-blue-200 dark:border-blue-800 p-5 shadow-md space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                {activeNote.sourceLabel}
              </p>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                {activeNote.title}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() =>
                  printHindiNoteAsPdf(
                    activeNote.title,
                    `कक्षा 10 RBSE 2027 · ${activeNote.sourceLabel}`,
                    activeNote.content
                  )
                }
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                PDF सेव / प्रिंट
              </button>
              <button
                onClick={() =>
                  downloadTextFile(
                    `${activeNote.chapterTitle.slice(0, 24)}-notes.txt`,
                    `${activeNote.title}\n\n${activeNote.content}`
                  )
                }
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-4 h-4" />
                डाउनलोड (.txt)
              </button>
              <button
                onClick={() => setActiveNote(null)}
                className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                बंद करें
              </button>
            </div>
          </div>
          <div className="max-h-[460px] overflow-y-auto pr-1">
            <RichText content={activeNote.content} />
          </div>
        </div>
      )}

      {/* Clean Chapter List (inspired by mobile chapter learning reference) */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {chapters.map((chapter) => {
          const prog: ChapterProgress = state.chapterProgress[chapter.id] || {
            status: 'not_started',
            confidence: 0,
            revisedCount: 0,
          };
          const statusMeta =
            STATUS_OPTIONS.find((o) => o.value === prog.status) || STATUS_OPTIONS[0];
          const isExpanded = expandedId === chapter.id;
          const chapterNotes = state.savedNotes.filter(
            (n) => n.subjectId === chapter.subjectId && n.chapterTitle === chapter.title
          );

          return (
            <div key={chapter.id} className="p-4 sm:p-5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/25">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>अध्याय {chapter.number}</span>
                    {chapter.unitLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{chapter.unitLabel}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className={`font-medium ${statusMeta.color}`}>{statusMeta.label}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1 leading-snug">
                    {chapter.title}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={() =>
                      onOpenTeacher(
                        chapter.subjectId,
                        chapter.title,
                        `अध्याय "${chapter.title}" को कक्षा 10 के लिए सरल हिंदी में समझाइए।`
                      )
                    }
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    सीखना शुरू करें
                  </button>
                  <button
                    onClick={() => setExpandedId(isExpanded ? null : chapter.id)}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    aria-label="अध्याय विकल्प"
                  >
                    {isExpanded ? 'कम देखें' : 'प्रगति व विकल्प'}
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                  {/* Quick Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => onOpenQuestions(chapter.subjectId, chapter.title)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4" />
                      महत्वपूर्ण प्रश्न बनाएं
                    </button>

                    <button
                      onClick={() => handleCreateNotes(chapter)}
                      disabled={generatingNoteFor === chapter.id}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      {generatingNoteFor === chapter.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                      {generatingNoteFor === chapter.id
                        ? 'नोट्स तैयार हो रहे हैं...'
                        : 'AI रिवीज़न नोट्स (PDF)'}
                    </button>

                    {chapterNotes.length > 0 && (
                      <button
                        onClick={() => setActiveNote(chapterNotes[0])}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <BookOpenCheck className="w-4 h-4" />
                        सेव नोट्स खोलें ({chapterNotes.length})
                      </button>
                    )}
                  </div>

                  {/* Status + Confidence + Revision */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        अध्याय की स्थिति
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {STATUS_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            onClick={() =>
                              onUpdateChapterProgress(chapter.id, {
                                status: opt.value,
                                confidence:
                                  opt.value === 'completed'
                                    ? Math.max(prog.confidence, 85)
                                    : prog.confidence,
                                lastStudied: new Date().toISOString().slice(0, 10),
                              })
                            }
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                              prog.status === opt.value
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                        <span>आत्मविश्वास स्तर</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {prog.confidence}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={prog.confidence}
                        onChange={(e) =>
                          onUpdateChapterProgress(chapter.id, {
                            confidence: Number(e.target.value),
                            lastStudied: new Date().toISOString().slice(0, 10),
                          })
                        }
                        className="w-full accent-blue-600 cursor-pointer h-2"
                      />
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          रिवीज़न संख्या: {prog.revisedCount} बार
                        </span>
                        <button
                          onClick={() =>
                            onUpdateChapterProgress(chapter.id, {
                              revisedCount: prog.revisedCount + 1,
                              lastStudied: new Date().toISOString().slice(0, 10),
                            })
                          }
                          className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          +1 रिवीज़न दर्ज करें
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Personal Note */}
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      व्यक्तिगत नोट / मुख्य बिंदु
                    </label>
                    <textarea
                      rows={2}
                      value={prog.personalNote || ''}
                      onChange={(e) =>
                        onUpdateChapterProgress(chapter.id, { personalNote: e.target.value })
                      }
                      placeholder="यहाँ अपने सूत्र, कठिन बिंदु या याद रखने के संकेत लिखें..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
