import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Loader2,
  Printer,
  Send,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { CHAPTERS, SUBJECTS, SUBJECT_MAP } from '../data/syllabus';
import type {
  AppState,
  ChatMessage,
  SavedNote,
  SubjectId,
  TeacherMode,
} from '../types';
import { askAiTeacher, getBlueprintContextForSubject } from '../utils/api';
import { printHindiNoteAsPdf } from '../utils/storage';
import { AiGuruAvatar } from './AiGuruAvatar';
import { RichText } from './RichText';

interface AiTeacherViewProps {
  state: AppState;
  initialSubject: SubjectId;
  initialChapter?: string;
  initialPrompt?: string;
  onClearInitialPrompt: () => void;
  onAddMessages: (msgs: ChatMessage[]) => void;
  onClearChat: () => void;
  onSaveNote: (note: SavedNote) => void;
}

const MODES: Array<{ id: TeacherMode; label: string }> = [
  { id: 'doubt', label: 'शंका समाधान' },
  { id: 'explain', label: 'सरल व्याख्या' },
  { id: 'step_by_step', label: 'चरण-दर-चरण' },
  { id: 'example', label: 'उदाहरण सहित' },
  { id: 'solve', label: 'प्रश्न हल करें' },
  { id: 'math_calc', label: 'गणित/संख्यात्मक हल' },
  { id: 'revision_notes', label: 'रिवीज़न नोट्स' },
];

const QUICK_PROMPTS = [
  {
    label: 'ओम का नियम सरल हिंदी में',
    subject: 'science' as SubjectId,
    chapter: 'विद्युत',
    mode: 'example' as TeacherMode,
    prompt: 'ओम का नियम क्या है? सूत्र, मात्रक और दैनिक जीवन का उदाहरण देकर सरल हिंदी में समझाएँ।',
  },
  {
    label: 'द्विघात सूत्र से समीकरण हल करें',
    subject: 'maths' as SubjectId,
    chapter: 'द्विघात समीकरण',
    mode: 'math_calc' as TeacherMode,
    prompt: 'द्विघात समीकरण 2x² - 7x + 3 = 0 को द्विघात सूत्र (श्रीधराचार्य सूत्र) से चरण-दर-चरण हल करें।',
  },
  {
    label: 'भारत में राष्ट्रवाद नोट्स',
    subject: 'sst' as SubjectId,
    chapter: 'भारत में राष्ट्रवाद',
    mode: 'revision_notes' as TeacherMode,
    prompt: '“भारत में राष्ट्रवाद” अध्याय के त्वरित रिवीज़न नोट्स और प्रमुख तिथियाँ तैयार करें।',
  },
  {
    label: 'सूरदास के पहले पद का भावार्थ',
    subject: 'hindi' as SubjectId,
    chapter: 'सूरदास (पद)',
    mode: 'explain' as TeacherMode,
    prompt: 'सूरदास के “ऊधौ, तुम हौ अति बड़भागी” पद का सरल हिंदी भावार्थ समझाइए।',
  },
];

export const AiTeacherView: React.FC<AiTeacherViewProps> = ({
  state,
  initialSubject,
  initialChapter = '',
  initialPrompt = '',
  onClearInitialPrompt,
  onAddMessages,
  onClearChat,
  onSaveNote,
}) => {
  const [subjectId, setSubjectId] = useState<SubjectId>(initialSubject);
  const [chapterTitle, setChapterTitle] = useState<string>(initialChapter);
  const [mode, setMode] = useState<TeacherMode>('doubt');
  const [input, setInput] = useState<string>(initialPrompt);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSubjectId(initialSubject);
  }, [initialSubject]);

  useEffect(() => {
    if (initialChapter) setChapterTitle(initialChapter);
  }, [initialChapter]);

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      onClearInitialPrompt();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.chatMessages.length, loading]);

  const subjectChapters = CHAPTERS.filter((c) => c.subjectId === subjectId);
  const currentSubject = SUBJECT_MAP[subjectId];

  const handleSend = async (
    overrideText?: string,
    overrideSubject?: SubjectId,
    overrideChapter?: string,
    overrideMode?: TeacherMode
  ) => {
    const questionText = (overrideText ?? input).trim();
    if (!questionText || loading) return;

    const useSub = overrideSubject || subjectId;
    const useChap = overrideChapter !== undefined ? overrideChapter : chapterTitle;
    const useMode = overrideMode || mode;
    if (overrideSubject) setSubjectId(overrideSubject);
    if (overrideChapter !== undefined) setChapterTitle(overrideChapter);
    if (overrideMode) setMode(overrideMode);

    setError(null);
    setInput('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: questionText,
      mode: useMode,
      subjectId: useSub,
      chapterTitle: useChap || undefined,
      createdAt: new Date().toISOString(),
    };
    onAddMessages([userMsg]);
    setLoading(true);

    try {
      const blueprintContext = getBlueprintContextForSubject(state.documents, useSub);
      const history = state.chatMessages.slice(-8).map((m) => ({
        role: m.role,
        text: m.text,
      }));
      const res = await askAiTeacher({
        question: questionText,
        subject: SUBJECT_MAP[useSub].name,
        chapter: useChap || undefined,
        mode: useMode,
        history,
        blueprintContext: blueprintContext || undefined,
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.answer,
        mode: useMode,
        subjectId: useSub,
        chapterTitle: useChap || undefined,
        createdAt: new Date().toISOString(),
      };
      onAddMessages([assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI शिक्षक से उत्तर प्राप्त नहीं हो सका।');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  const handleSaveAsNote = (msg: ChatMessage) => {
    const subId = msg.subjectId || subjectId;
    const chap = msg.chapterTitle || chapterTitle || 'सामान्य प्रश्न';
    const note: SavedNote = {
      id: `note-${Date.now()}`,
      subjectId: subId,
      chapterTitle: chap,
      title: `${SUBJECT_MAP[subId].name} — ${chap}`,
      content: msg.text,
      createdAt: new Date().toISOString(),
      sourceLabel: 'AI गुरु जी संवाद नोट्स',
    };
    onSaveNote(note);
    setSavedId(msg.id);
    setTimeout(() => setSavedId(null), 2000);
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-140px)] lg:h-[calc(100dvh-116px)] min-h-[540px] rounded-3xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 overflow-hidden animate-fade-in">
      {/* Top Tutor Header */}
      <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-blue-50/80 via-indigo-50/70 to-purple-50/80 dark:from-blue-950/40 dark:via-indigo-950/35 dark:to-purple-950/40">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AiGuruAvatar size={46} className="shrink-0 drop-shadow-sm" />
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
                AI गुरु जी — हिंदी शिक्षक
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {currentSubject.name}
                {chapterTitle ? ` · ${chapterTitle}` : ' · सरल हिंदी व्याख्या व समाधान'}
              </p>
            </div>
          </div>

          <button
            onClick={onClearChat}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            चैट साफ़ करें
          </button>
        </div>

        {/* Context Selectors */}
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value as SubjectId);
              setChapterTitle('');
            }}
            aria-label="विषय चुनें"
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                विषय: {s.name}
              </option>
            ))}
          </select>

          <select
            value={chapterTitle}
            onChange={(e) => setChapterTitle(e.target.value)}
            aria-label="अध्याय चुनें"
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            <option value="">सभी अध्याय / सामान्य प्रश्न</option>
            {subjectChapters.map((c) => (
              <option key={c.id} value={c.title}>
                {c.number}. {c.title}
              </option>
            ))}
          </select>
        </div>

        {/* Teaching Mode Strip */}
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                mode === m.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:border-blue-400'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/50 dark:bg-[#0B1020]/50">
        {state.chatMessages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser && <AiGuruAvatar size={32} className="shrink-0 mt-1 hidden sm:block" />}
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
                  isUser
                    ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm'
                    : 'bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 shadow-xs'
                }`}
              >
                {isUser ? (
                  <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                ) : (
                  <>
                    <RichText content={msg.text} />
                    <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                      <button
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1 cursor-pointer min-h-[30px] px-1.5"
                      >
                        {copiedId === msg.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedId === msg.id ? 'कॉपी हो गया' : 'कॉपी'}
                      </button>
                      <button
                        onClick={() => handleSaveAsNote(msg)}
                        className="text-slate-500 hover:text-purple-600 dark:hover:text-purple-400 inline-flex items-center gap-1 cursor-pointer min-h-[30px] px-1.5"
                      >
                        {savedId === msg.id ? <Check className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                        {savedId === msg.id ? 'सेव हो गया' : 'नोट्स में सेव'}
                      </button>
                      <button
                        onClick={() =>
                          printHindiNoteAsPdf(
                            msg.chapterTitle || 'AI गुरु जी समाधान',
                            `विषय: ${SUBJECT_MAP[msg.subjectId || subjectId].name} · कक्षा 10 RBSE 2027`,
                            msg.text
                          )
                        }
                        className="text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-center gap-1 cursor-pointer min-h-[30px] px-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        PDF प्रिंट
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}

        {state.chatMessages.length <= 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp.label}
                onClick={() => handleSend(qp.prompt, qp.subject, qp.chapter, qp.mode)}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A30] hover:border-blue-400 p-3.5 transition-colors cursor-pointer"
              >
                <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                  {SUBJECT_MAP[qp.subject].name} · {qp.chapter}
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                  {qp.label}
                </p>
              </button>
            ))}
          </div>
        )}

        {loading && (
          <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
            <AiGuruAvatar size={30} className="shrink-0" />
            <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 px-4 py-3 inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>AI गुरु जी सरल हिंदी उत्तर तैयार कर रहे हैं...</span>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-800 dark:text-red-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-3 sm:p-4 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131A30] flex items-end gap-2"
      >
        <textarea
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="अपना प्रश्न, गणित का सवाल या अध्याय का नाम लिखें..."
          className="flex-1 min-h-[46px] max-h-28 resize-none rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-4 py-3 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="प्रश्न भेजें"
          className="min-h-[46px] min-w-[46px] rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 hover:opacity-95 text-white flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer transition-opacity"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
        </button>
      </form>
    </div>
  );
};
