import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileCheck2,
  History,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CHAPTERS, SUBJECTS, SUBJECT_MAP } from '../data/syllabus';
import {
  checkIsAdminUser,
  deleteGeneratedPaperCloud,
  listGeneratedPapersCloud,
  listOfficialBlueprints,
  listPaperAttemptsCloud,
  saveGeneratedPaperCloud,
} from '../firebase/paperService';
import {
  OFFICIAL_RBSE_PAPER_DISCLAIMER,
  OFFICIAL_RBSE_PORTAL_URL,
  type AppState,
  type DifficultyLevel,
  type GeneratedPaperRecord,
  type NavTab,
  type OfficialBlueprintRecord,
  type PaperAttemptRecord,
  type PaperMedium,
  type PaperMode,
  type SubjectId,
} from '../types';
import { generateBlueprintPaperApi } from '../utils/api';
import { validatePaperAgainstBlueprint } from '../utils/paperValidation';
import { AdminBlueprintManager } from './paperGenerator/AdminBlueprintManager';
import { PaperExamMode } from './paperGenerator/PaperExamMode';
import { PaperPreviewAndPdf } from './paperGenerator/PaperPreviewAndPdf';

interface BlueprintPaperGeneratorViewProps {
  authUser: User;
  state: AppState;
  onNavigate: (tab: NavTab) => void;
}

const PAPER_MODES: Array<{ id: PaperMode; label: string; desc: string }> = [
  {
    id: 'full_board_model',
    label: 'Full Board Model Paper',
    desc: 'केवल सत्यापित आधिकारिक RBSE 2026–27 Blueprint के सटीक पैटर्न पर पूर्ण पेपर',
  },
  { id: 'chapter_wise', label: 'Chapter-wise Test', desc: 'चुने हुए अध्यायों का अभ्यास पेपर' },
  { id: 'unit_wise', label: 'Unit-wise Test', desc: 'इकाई-आधारित मिश्रित अभ्यास' },
  { id: 'important_practice', label: 'Important Practice Paper', desc: 'परीक्षा-उपयोगी महत्वपूर्ण प्रश्न' },
  { id: 'mcq_paper', label: 'MCQ Special Paper', desc: 'केवल बहुविकल्पीय वस्तुनिष्ठ प्रश्न' },
  { id: 'case_based', label: 'Case-Based Paper', desc: 'गद्यांश / परिस्थिति आधारित प्रश्न' },
  { id: 'full_syllabus_practice', label: 'Full Syllabus Practice', desc: 'संपूर्ण पाठ्यक्रम अभ्यास सेट' },
];

type SubTab = 'generate' | 'saved' | 'attempts' | 'admin';

export const BlueprintPaperGeneratorView: React.FC<BlueprintPaperGeneratorViewProps> = ({
  authUser,
  state,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('generate');
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingCloud, setLoadingCloud] = useState(true);

  const [blueprints, setBlueprints] = useState<OfficialBlueprintRecord[]>([]);
  const [savedPapers, setSavedPapers] = useState<GeneratedPaperRecord[]>([]);
  const [attempts, setAttempts] = useState<PaperAttemptRecord[]>([]);

  // Generator controls
  const [subjectId, setSubjectId] = useState<SubjectId>('science');
  const [medium, setMedium] = useState<PaperMedium>('hi');
  const [paperMode, setPaperMode] = useState<PaperMode>('full_board_model');
  const [difficultyLevel, setDifficultyLevel] = useState<DifficultyLevel>('balanced');
  const [paperCount, setPaperCount] = useState<number>(1);
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);

  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [activePaper, setActivePaper] = useState<GeneratedPaperRecord | null>(null);
  const [examPaper, setExamPaper] = useState<GeneratedPaperRecord | null>(null);
  const [resumeAttempt, setResumeAttempt] = useState<PaperAttemptRecord | null>(null);

  const loadAll = useCallback(async () => {
    setLoadingCloud(true);
    try {
      const adminFlag = await checkIsAdminUser(authUser);
      setIsAdmin(adminFlag);
      const [bpList, paperList, attList] = await Promise.all([
        listOfficialBlueprints(adminFlag),
        listGeneratedPapersCloud(authUser.uid),
        listPaperAttemptsCloud(authUser.uid),
      ]);
      setBlueprints(bpList);
      setSavedPapers(paperList);
      setAttempts(attList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'डेटा लोड करने में समस्या आई।');
    } finally {
      setLoadingCloud(false);
    }
  }, [authUser]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const subjectChapters = useMemo(
    () => CHAPTERS.filter((c) => c.subjectId === subjectId),
    [subjectId]
  );

  useEffect(() => {
    setSelectedChapters([]);
  }, [subjectId]);

  const verifiedBlueprintForSelection = useMemo(() => {
    const exact = blueprints.find(
      (b) =>
        b.status === 'verified' &&
        b.subjectId === subjectId &&
        b.medium === medium &&
        b.docType === 'blueprint'
    );
    if (exact) return exact;
    return (
      blueprints.find(
        (b) => b.status === 'verified' && b.subjectId === subjectId && b.docType === 'blueprint'
      ) || null
    );
  }, [blueprints, subjectId, medium]);

  const toggleChapter = (title: string) => {
    setSelectedChapters((prev) =>
      prev.includes(title) ? prev.filter((x) => x !== title) : [...prev, title]
    );
  };

  const handleGenerate = async () => {
    setError(null);
    if (paperMode === 'full_board_model' && !verifiedBlueprintForSelection) {
      setError(
        'इस विषय के लिए सत्यापित आधिकारिक RBSE 2026–27 Blueprint अपलोड नहीं है। हम बिना आधिकारिक Blueprint के कोई काल्पनिक पूर्ण बोर्ड मॉडल पेपर तैयार नहीं करते।'
      );
      return;
    }

    const sub = SUBJECT_MAP[subjectId];
    const refDocs = state.documents
      .filter((d) => d.subjectId === subjectId || d.subjectId === 'all')
      .slice(0, 2)
      .map((d) => `[${d.docType}: ${d.fileName}]\n${d.text.slice(0, 1400)}`)
      .join('\n\n');

    setGenerating(true);
    try {
      let lastPaper: GeneratedPaperRecord | null = null;
      const totalToMake = Math.min(3, Math.max(1, paperCount));
      for (let i = 0; i < totalToMake; i++) {
        setGenProgress(
          totalToMake > 1
            ? `मॉडल पेपर ${i + 1} / ${totalToMake} तैयार हो रहा है...`
            : 'प्रश्न-पत्र व अलग उत्तर कुंजी तैयार हो रही है...'
        );
        const res = await generateBlueprintPaperApi({
          subjectId,
          subjectName: sub?.name || subjectId,
          subjectCode: verifiedBlueprintForSelection?.subjectCode || '',
          medium,
          paperMode,
          session: verifiedBlueprintForSelection?.session || '2026-27',
          difficultyLevel,
          selectedChapters,
          blueprint: verifiedBlueprintForSelection
            ? (verifiedBlueprintForSelection as unknown as Record<string, unknown>)
            : null,
          referenceText: refDocs,
        });

        const bpForValidation =
          paperMode === 'full_board_model' ? verifiedBlueprintForSelection : null;
        const clientValidation = validatePaperAgainstBlueprint(res.paper, bpForValidation);

        const record: GeneratedPaperRecord = {
          ...res.paper,
          id: `paper_${subjectId}_${Date.now()}_${i}`,
          ownerId: authUser.uid,
          validation: clientValidation,
          disclaimer: OFFICIAL_RBSE_PAPER_DISCLAIMER,
          title:
            totalToMake > 1 ? `${res.paper.title} (सेट ${i + 1})` : res.paper.title,
          createdAtStr: new Date().toISOString(),
        };

        await saveGeneratedPaperCloud(authUser.uid, record);
        setSavedPapers((prev) => [record, ...prev]);
        lastPaper = record;
      }

      if (lastPaper) {
        setActivePaper(lastPaper);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'प्रश्न-पत्र बनाने में समस्या आई।');
    } finally {
      setGenerating(false);
      setGenProgress('');
    }
  };

  const handleDeleteSaved = async (paperId: string) => {
    try {
      await deleteGeneratedPaperCloud(authUser.uid, paperId);
      setSavedPapers((prev) => prev.filter((p) => p.id !== paperId));
      if (activePaper?.id === paperId) setActivePaper(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'पेपर हटाने में समस्या आई।');
    }
  };

  // --- Exam Mode View ---
  if (examPaper) {
    return (
      <PaperExamMode
        uid={authUser.uid}
        paper={examPaper}
        existingAttempt={resumeAttempt}
        onExit={() => {
          setExamPaper(null);
          setResumeAttempt(null);
        }}
        onAttemptSaved={(att) => {
          setAttempts((prev) => [att, ...prev.filter((a) => a.id !== att.id)]);
        }}
      />
    );
  }

  // --- Preview & PDF View ---
  if (activePaper) {
    return (
      <PaperPreviewAndPdf
        paper={activePaper}
        onBack={() => setActivePaper(null)}
        onStartExam={(p) => {
          setResumeAttempt(null);
          setExamPaper(p);
        }}
        onUpdatePaper={(updated) => {
          setActivePaper(updated);
          setSavedPapers((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
        }}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-blue-700 via-indigo-700 to-purple-700 text-white p-5 sm:p-7 shadow-lg shadow-blue-700/15">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2.5">
              <FileCheck2 className="w-6 h-6 shrink-0" />
              Official RBSE Blueprint Paper Generator
            </h1>
            <p className="text-sm text-blue-100">
              RBSE 2026–27 के आधिकारिक Blueprint के अनुसार मॉडल पेपर बनाएं।
            </p>
            <p className="text-xs text-blue-100/85">
              कक्षा 10 · हिंदी एवं English माध्यम · अलग उत्तर कुंजी, 9-सूत्रीय सत्यापन और PDF डाउनलोड
            </p>
          </div>
          <a
            href={OFFICIAL_RBSE_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            rajeduboard.rajasthan.gov.in
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'generate', label: 'पेपर बनाएं (Generate)', icon: Sparkles },
            { id: 'saved', label: `मेरे पेपर (${savedPapers.length})`, icon: FileCheck2 },
            { id: 'attempts', label: `प्रयास इतिहास (${attempts.length})`, icon: History },
            {
              id: 'admin',
              label: isAdmin ? 'Blueprint प्रबंधन (Admin)' : 'आधिकारिक Blueprints',
              icon: ShieldCheck,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-sm'
                  : 'bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-900 dark:text-red-100 flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loadingCloud ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          आधिकारिक Blueprints व आपके पेपर लोड हो रहे हैं...
        </div>
      ) : subTab === 'admin' ? (
        <AdminBlueprintManager
          uid={authUser.uid}
          isAdmin={isAdmin}
          blueprints={blueprints}
          onRefresh={loadAll}
        />
      ) : subTab === 'saved' ? (
        <div className="space-y-3">
          {savedPapers.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              अभी कोई प्रश्न-पत्र सहेजा नहीं गया है। "पेपर बनाएं" टैब से अपना पहला पेपर तैयार करें।
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedPapers.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {p.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {p.subjectName} · {p.medium === 'en' ? 'English' : 'हिंदी'} · {p.totalMarks} अंक ·{' '}
                        {p.durationLabel}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                        p.validation?.compliant
                          ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                          : 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300'
                      }`}
                    >
                      {p.validation?.compliant ? 'सत्यापित' : 'समीक्षा'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    स्रोत: {p.sourceDocumentName}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setActivePaper(p)}
                      className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      खोलें / PDF
                    </button>
                    <button
                      onClick={() => {
                        setResumeAttempt(null);
                        setExamPaper(p);
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      परीक्षा दें
                    </button>
                    <button
                      onClick={() => handleDeleteSaved(p.id)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 text-xs inline-flex items-center cursor-pointer"
                      aria-label="हटाएं"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : subTab === 'attempts' ? (
        <div className="space-y-3">
          {attempts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              अभी कोई पेपर परीक्षा प्रयास दर्ज नहीं है।
            </div>
          ) : (
            <div className="space-y-3">
              {attempts.map((att) => {
                const matchedPaper = savedPapers.find((p) => p.id === att.paperId);
                return (
                  <div
                    key={att.id}
                    className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {att.paperTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        स्थिति: {att.status === 'submitted' ? 'जमा (Submitted)' : 'जारी (In Progress)'} ·
                        MCQ: {att.mcqCorrect}/{att.mcqTotal} ({att.mcqScore} अंक) ·{' '}
                        {new Date(att.startedAtStr).toLocaleDateString('hi-IN')}
                      </p>
                      {att.weakChapters.length > 0 && (
                        <p className="text-xs text-amber-700 dark:text-amber-300">
                          कमजोर अध्याय: {att.weakChapters.join(', ')}
                        </p>
                      )}
                    </div>
                    {matchedPaper && (
                      <button
                        onClick={() => {
                          setResumeAttempt(att);
                          setExamPaper(matchedPaper);
                        }}
                        className="min-h-[38px] px-4 rounded-xl border border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        {att.status === 'submitted' ? 'समीक्षा देखें' : 'जारी रखें'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Generate Tab */
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-5 space-y-5">
            {/* Subject, Medium, Difficulty, Count */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  विषय चुनें (Subject)
                </label>
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value as SubjectId)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.englishName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  माध्यम (Medium)
                </label>
                <select
                  value={medium}
                  onChange={(e) => setMedium(e.target.value as PaperMedium)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                >
                  <option value="hi">हिंदी माध्यम (Hindi)</option>
                  <option value="en">English Medium</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  कठिनाई स्तर (Difficulty)
                </label>
                <select
                  value={difficultyLevel}
                  onChange={(e) => setDifficultyLevel(e.target.value as DifficultyLevel)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                >
                  <option value="balanced">संतुलित (Balanced)</option>
                  <option value="easy">आसान (Easy)</option>
                  <option value="medium">मध्यम (Medium)</option>
                  <option value="hard">कठिन (Hard)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  पेपर संख्या (Count)
                </label>
                <select
                  value={paperCount}
                  onChange={(e) => setPaperCount(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                >
                  <option value={1}>1 पेपर</option>
                  <option value={2}>2 अलग पेपर</option>
                  <option value={3}>3 अलग पेपर</option>
                </select>
              </div>
            </div>

            {/* Paper Mode Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                पेपर मोड चुनें (Paper Mode)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {PAPER_MODES.map((m) => {
                  const active = paperMode === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setPaperMode(m.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-blue-600 bg-blue-50/90 dark:bg-blue-950/50 ring-1 ring-blue-500/40'
                          : 'border-slate-200 dark:border-slate-700 hover:border-blue-400'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{m.label}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {m.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Official Blueprint Status Box (especially for full_board_model) */}
            {paperMode === 'full_board_model' && (
              <div
                className={`rounded-2xl border p-4 ${
                  verifiedBlueprintForSelection
                    ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30'
                }`}
              >
                {verifiedBlueprintForSelection ? (
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-emerald-950 dark:text-emerald-100">
                        सत्यापित आधिकारिक Blueprint उपलब्ध:{' '}
                        {verifiedBlueprintForSelection.sourceTitle}
                      </p>
                      <p className="text-emerald-800 dark:text-emerald-200">
                        सत्र {verifiedBlueprintForSelection.session} · पूर्णांक:{' '}
                        {verifiedBlueprintForSelection.totalTheoryMarks} · समय:{' '}
                        {verifiedBlueprintForSelection.durationLabel} · खण्ड:{' '}
                        {verifiedBlueprintForSelection.sections.length}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-xs space-y-1">
                        <p className="font-bold text-amber-950 dark:text-amber-100">
                          "{SUBJECT_MAP[subjectId]?.name}" के लिए आधिकारिक RBSE 2026–27 Blueprint अपलोड/सत्यापित नहीं है।
                        </p>
                        <p className="text-amber-800 dark:text-amber-200 leading-relaxed">
                          सटीक ईमानदारी नीति के अनुसार, बिना आधिकारिक Blueprint के Full Board Model Paper नहीं बनाया जाता। कृपया आधिकारिक PDF अपलोड/सत्यापित होने तक अभ्यास मोड (Chapter-wise / MCQ / Important Practice) का उपयोग करें।
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setSubTab('admin')}
                      className="min-h-[38px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      {isAdmin ? 'Blueprint अपलोड करें' : 'दस्तावेज़ स्थिति देखें'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Chapter Selector for non-full-board modes */}
            {paperMode !== 'full_board_model' && paperMode !== 'full_syllabus_practice' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    अध्याय चुनें (वैकल्पिक — खाली छोड़ने पर संपूर्ण विषय से प्रश्न)
                  </label>
                  {selectedChapters.length > 0 && (
                    <button
                      onClick={() => setSelectedChapters([])}
                      className="text-xs text-blue-600 hover:underline cursor-pointer"
                    >
                      साफ़ करें ({selectedChapters.length})
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto p-1">
                  {subjectChapters.map((ch) => {
                    const checked = selectedChapters.includes(ch.title);
                    return (
                      <button
                        key={ch.id}
                        onClick={() => toggleChapter(ch.title)}
                        className={`px-3 py-1.5 rounded-xl border text-xs transition-all cursor-pointer ${
                          checked
                            ? 'bg-indigo-600 text-white border-indigo-600 font-semibold'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {ch.number}. {ch.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Generate CTA */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl">
                {OFFICIAL_RBSE_PAPER_DISCLAIMER}
              </p>
              <button
                onClick={handleGenerate}
                disabled={
                  generating ||
                  (paperMode === 'full_board_model' && !verifiedBlueprintForSelection)
                }
                className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:opacity-95 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-sm"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {genProgress || 'तैयार हो रहा है...'}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    मॉडल पेपर तैयार करें
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
