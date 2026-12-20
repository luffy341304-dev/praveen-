import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileUp,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SUBJECTS } from '../../data/syllabus';
import {
  deleteOfficialBlueprintCloud,
  saveOfficialBlueprintCloud,
} from '../../firebase/paperService';
import {
  OFFICIAL_RBSE_PORTAL_URL,
  type BlueprintChapterWeight,
  type BlueprintSectionSpec,
  type OfficialBlueprintRecord,
  type OfficialDocKind,
  type OfficialQuestionType,
  type PaperMedium,
  type SubjectId,
} from '../../types';
import { extractOfficialBlueprintApi, extractPdfFile } from '../../utils/api';
import { validateBlueprintCompleteness } from '../../utils/paperValidation';

interface AdminBlueprintManagerProps {
  uid: string;
  isAdmin: boolean;
  blueprints: OfficialBlueprintRecord[];
  onRefresh: () => Promise<void>;
}

const QUESTION_TYPES: Array<{ value: OfficialQuestionType; label: string }> = [
  { value: 'mcq', label: 'MCQ (बहुविकल्पीय)' },
  { value: 'fill_blank', label: 'रिक्त स्थान' },
  { value: 'very_short', label: 'अति लघु उत्तरात्मक' },
  { value: 'short', label: 'लघु उत्तरात्मक' },
  { value: 'long', label: 'दीर्घ / निबंधात्मक' },
  { value: 'case_based', label: 'केस-आधारित' },
  { value: 'numerical', label: 'संख्यात्मक (Numerical)' },
  { value: 'map', label: 'मानचित्र (Map)' },
  { value: 'grammar', label: 'व्याकरण' },
  { value: 'writing', label: 'लेखन (पत्र/निबंध)' },
];

const DOC_KIND_LABELS: Record<OfficialDocKind, string> = {
  blueprint: 'आधिकारिक Blueprint 2026–27',
  syllabus: 'पाठ्यक्रम (Syllabus) 2026–27',
  model_paper: 'आधिकारिक मॉडल पेपर 2027',
  marking_scheme: 'अंक विभाजन / उत्तर कुंजी',
};

function createEmptySection(index: number): BlueprintSectionSpec {
  const code = String.fromCharCode(65 + index);
  return {
    code,
    title: `खण्ड ${code}`,
    questionType: 'short',
    questionCount: 1,
    marksPerQuestion: 2,
    totalMarks: 2,
    internalChoiceCount: 0,
    isCaseBased: false,
    instructions: '',
  };
}

function createEmptyDraft(uid: string): OfficialBlueprintRecord {
  const now = new Date().toISOString();
  return {
    id: `bp_2026_27_${Date.now()}`,
    session: '2026-27',
    classLevel: '10',
    subjectId: 'science',
    subjectName: 'विज्ञान',
    subjectCode: '',
    medium: 'hi',
    docType: 'blueprint',
    fileName: '',
    sourceTitle: '',
    sourceUrl: OFFICIAL_RBSE_PORTAL_URL,
    status: 'draft',
    totalTheoryMarks: 0,
    internalAssessmentMarks: 0,
    durationMinutes: 0,
    durationLabel: '',
    sections: [],
    chapterWeightage: [],
    competencyWeightage: [],
    difficultyDistribution: {},
    generalInstructions: [],
    missingFields: [],
    rawText: '',
    uploadedByUid: uid,
    createdAtStr: now,
    updatedAtStr: now,
  };
}

export const AdminBlueprintManager: React.FC<AdminBlueprintManagerProps> = ({
  uid,
  isAdmin,
  blueprints,
  onRefresh,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<OfficialBlueprintRecord>(() => createEmptyDraft(uid));
  const [instructionsText, setInstructionsText] = useState('');
  const [useAiOcr, setUseAiOcr] = useState(false);

  const [extractingPdf, setExtractingPdf] = useState(false);
  const [extractingBp, setExtractingBp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const updateDraft = (patch: Partial<OfficialBlueprintRecord>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSubjectChange = (subjectId: SubjectId) => {
    const sub = SUBJECTS.find((s) => s.id === subjectId);
    updateDraft({
      subjectId,
      subjectName: sub ? sub.name : subjectId,
    });
  };

  const startNew = () => {
    setEditingId(null);
    setDraft(createEmptyDraft(uid));
    setInstructionsText('');
    setFeedback(null);
  };

  const startEdit = (bp: OfficialBlueprintRecord) => {
    setEditingId(bp.id);
    setDraft({
      ...bp,
      sections: bp.sections.map((s) => ({ ...s })),
      chapterWeightage: bp.chapterWeightage.map((c) => ({ ...c })),
      competencyWeightage: bp.competencyWeightage.map((c) => ({ ...c })),
      generalInstructions: [...bp.generalInstructions],
      missingFields: [...bp.missingFields],
    });
    setInstructionsText(bp.generalInstructions.join('\n'));
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setExtractingPdf(true);
    try {
      const res = await extractPdfFile(file, useAiOcr);
      updateDraft({
        fileName: res.fileName,
        rawText: res.text.slice(0, 38000),
        sourceTitle: draft.sourceTitle || res.fileName.replace(/\.pdf$/i, ''),
      });
      setFeedback({
        type: 'ok',
        text: `PDF से ${res.charCount.toLocaleString()} अक्षर निकाले गए (${res.method === 'ai-ocr' ? 'AI OCR' : 'Text Layer'})। अब "आधिकारिक Blueprint निकालें" दबाएं।`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'PDF पढ़ने में त्रुटि आई।',
      });
    } finally {
      setExtractingPdf(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExtractStructure = async () => {
    if (!draft.rawText || draft.rawText.trim().length < 40) {
      setFeedback({
        type: 'err',
        text: 'कृपया पहले आधिकारिक PDF अपलोड करें या कम से कम 40 अक्षर का पाठ पेस्ट करें।',
      });
      return;
    }
    setFeedback(null);
    setExtractingBp(true);
    try {
      const res = await extractOfficialBlueprintApi({
        text: draft.rawText,
        subjectName: draft.subjectName,
        session: draft.session,
        medium: draft.medium,
        docType: draft.docType,
      });
      const ex = res.extracted || {};
      const nextSections: BlueprintSectionSpec[] = Array.isArray(ex.sections)
        ? ex.sections.map((s, idx) => ({
            code: s.code || String.fromCharCode(65 + idx),
            title: s.title || `खण्ड ${s.code || idx + 1}`,
            questionType: (QUESTION_TYPES.some((t) => t.value === s.questionType)
              ? s.questionType
              : 'short') as OfficialQuestionType,
            questionCount: Number(s.questionCount) || 0,
            marksPerQuestion: Number(s.marksPerQuestion) || 0,
            totalMarks:
              Number(s.totalMarks) || (Number(s.questionCount) || 0) * (Number(s.marksPerQuestion) || 0),
            internalChoiceCount: Number(s.internalChoiceCount) || 0,
            isCaseBased: Boolean(s.isCaseBased || s.questionType === 'case_based'),
            instructions: s.instructions || '',
          }))
        : [];
      const nextChapters: BlueprintChapterWeight[] = Array.isArray(ex.chapterWeightage)
        ? ex.chapterWeightage.map((c) => ({
            chapterName: String(c.chapterName || ''),
            marks: Number(c.marks) || 0,
            questionCount: typeof c.questionCount === 'number' ? c.questionCount : undefined,
          }))
        : [];
      const nextInst = Array.isArray(ex.generalInstructions) ? ex.generalInstructions : [];
      updateDraft({
        subjectCode: ex.subjectCode || '',
        totalTheoryMarks: Number(ex.totalTheoryMarks) || 0,
        internalAssessmentMarks: Number(ex.internalAssessmentMarks) || 0,
        durationMinutes: Number(ex.durationMinutes) || 0,
        durationLabel: ex.durationLabel || '',
        sections: nextSections,
        chapterWeightage: nextChapters,
        competencyWeightage: Array.isArray(ex.competencyWeightage) ? ex.competencyWeightage : [],
        difficultyDistribution: ex.difficultyDistribution || {},
        generalInstructions: nextInst,
        missingFields: Array.isArray(ex.missingFields) ? ex.missingFields : [],
      });
      setInstructionsText(nextInst.join('\n'));
      setFeedback({
        type: 'ok',
        text: 'संरचना निकाल ली गई है। कृपया प्रत्येक खण्ड, अंक और समय की आधिकारिक PDF से जांच करके ही "सत्यापित (Verified)" के रूप में सहेजें।',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Blueprint निकालने में समस्या आई।',
      });
    } finally {
      setExtractingBp(false);
    }
  };

  const handleSectionChange = (idx: number, patch: Partial<BlueprintSectionSpec>) => {
    const next = draft.sections.map((s, i) => {
      if (i !== idx) return s;
      const merged = { ...s, ...patch };
      if (patch.questionCount !== undefined || patch.marksPerQuestion !== undefined) {
        merged.totalMarks = Number(merged.questionCount || 0) * Number(merged.marksPerQuestion || 0);
      }
      if (patch.questionType === 'case_based') merged.isCaseBased = true;
      return merged;
    });
    updateDraft({ sections: next });
  };

  const handleChapterChange = (idx: number, patch: Partial<BlueprintChapterWeight>) => {
    const next = draft.chapterWeightage.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    updateDraft({ chapterWeightage: next });
  };

  const handleSave = async (targetStatus: 'draft' | 'verified') => {
    setFeedback(null);
    const parsedInstructions = instructionsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const record: OfficialBlueprintRecord = {
      ...draft,
      generalInstructions: parsedInstructions,
      status: targetStatus,
      durationLabel:
        draft.durationLabel.trim() ||
        (draft.durationMinutes > 0
          ? `${Math.floor(draft.durationMinutes / 60)} घं. ${draft.durationMinutes % 60} मि.`
          : ''),
    };

    if (targetStatus === 'verified') {
      const check = validateBlueprintCompleteness(record);
      if (!check.valid) {
        setFeedback({
          type: 'err',
          text: `सत्यापित (Verified) सहेजने से पहले सुधारें: ${check.errors.join(' ')}`,
        });
        return;
      }
    } else if (!record.sourceTitle.trim()) {
      setFeedback({ type: 'err', text: 'ड्राफ्ट सहेजने के लिए दस्तावेज़ शीर्षक आवश्यक है।' });
      return;
    }

    setSaving(true);
    try {
      await saveOfficialBlueprintCloud(record, Boolean(editingId));
      await onRefresh();
      setFeedback({
        type: 'ok',
        text:
          targetStatus === 'verified'
            ? 'आधिकारिक Blueprint सत्यापित (Verified) रूप से सहेजा गया। अब छात्र इसका उपयोग करके पूर्ण मॉडल पेपर बना सकते हैं।'
            : 'Blueprint ड्राफ्ट के रूप में सहेजा गया (जब तक सत्यापित नहीं होगा, यह छात्रों को नहीं दिखेगा)।',
      });
      if (!editingId) {
        setEditingId(record.id);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Blueprint सहेजने में त्रुटि आई।',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (bp: OfficialBlueprintRecord) => {
    if (!isAdmin) return;
    setDeletingId(bp.id);
    setFeedback(null);
    try {
      await deleteOfficialBlueprintCloud(bp.id);
      await onRefresh();
      if (editingId === bp.id) startNew();
      setFeedback({ type: 'ok', text: `"${bp.sourceTitle}" हटाया गया।` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'हटाने में समस्या आई।',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const sectionSum = draft.sections.reduce((acc, s) => acc + (Number(s.totalMarks) || 0), 0);
  const completeness = validateBlueprintCompleteness({
    ...draft,
    generalInstructions: instructionsText.split('\n').filter((l) => l.trim()),
  });

  return (
    <div className="space-y-6">
      {/* Official Portal Reference Strip */}
      <div className="rounded-2xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/80 dark:bg-blue-950/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-blue-950 dark:text-blue-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            आधिकारिक RBSE स्रोत दस्तावेज़ नीति (2026–27)
          </p>
          <p className="text-xs text-blue-800 dark:text-blue-200/90 mt-1 leading-relaxed">
            केवल राजस्थान माध्यमिक शिक्षा बोर्ड (RBSE) की आधिकारिक वेबसाइट से प्राप्त दस्तावेज़ों को ही Verified माना जाता है। कोई अनौपचारिक या AI-जनरेटेड पैटर्न आधिकारिक Blueprint नहीं माना जाएगा।
          </p>
        </div>
        <a
          href={OFFICIAL_RBSE_PORTAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          RBSE आधिकारिक पोर्टल
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-sm flex items-start gap-2.5 ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100'
              : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-100'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          )}
          <span className="leading-relaxed">{feedback.text}</span>
        </div>
      )}

      {/* Admin Upload & Extraction Form */}
      {isAdmin ? (
        <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingId ? 'आधिकारिक Blueprint संपादित / अपडेट करें' : 'नया आधिकारिक Blueprint अपलोड करें'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Admin Blueprint Manager · केवल अधिकृत प्रशासकों के लिए
              </p>
            </div>
            {editingId && (
              <button
                onClick={startNew}
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                + नया Blueprint जोड़ें
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                शैक्षणिक सत्र (Session)
              </label>
              <select
                value={draft.session}
                onChange={(e) => updateDraft({ session: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                <option value="2026-27">2026-27</option>
                <option value="2027-28">2027-28</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                विषय (Subject)
              </label>
              <select
                value={draft.subjectId}
                onChange={(e) => handleSubjectChange(e.target.value as SubjectId)}
                disabled={Boolean(editingId)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm disabled:opacity-60"
              >
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.englishName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                माध्यम (Medium)
              </label>
              <select
                value={draft.medium}
                onChange={(e) => updateDraft({ medium: e.target.value as PaperMedium })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                <option value="hi">हिंदी माध्यम (Hindi)</option>
                <option value="en">English Medium</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                दस्तावेज़ प्रकार
              </label>
              <select
                value={draft.docType}
                onChange={(e) => updateDraft({ docType: e.target.value as OfficialDocKind })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                {Object.entries(DOC_KIND_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                आधिकारिक दस्तावेज़ शीर्षक
              </label>
              <input
                type="text"
                value={draft.sourceTitle}
                onChange={(e) => updateDraft({ sourceTitle: e.target.value })}
                placeholder="उदा. RBSE Class 10 Science Blueprint 2026-27"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                आधिकारिक स्रोत URL
              </label>
              <input
                type="url"
                value={draft.sourceUrl}
                onChange={(e) => updateDraft({ sourceUrl: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          {/* PDF Upload Zone */}
          <div className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-900/40">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  आधिकारिक PDF अपलोड करें या नीचे पाठ पेस्ट करें
                </p>
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useAiOcr}
                    onChange={(e) => setUseAiOcr(e.target.checked)}
                    className="rounded"
                  />
                  स्कैन PDF के लिए AI OCR उपयोग करें (अधिकतम 8MB)
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf"
                  onChange={handlePdfUpload}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={extractingPdf}
                  className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  {extractingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileUp className="w-4 h-4" />
                  )}
                  PDF अपलोड करें
                </button>
                <button
                  onClick={handleExtractStructure}
                  disabled={extractingBp || !draft.rawText.trim()}
                  className="min-h-[42px] px-4 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  {extractingBp ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  आधिकारिक Blueprint निकालें
                </button>
              </div>
            </div>
            {draft.fileName && (
              <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                चयनित फ़ाइल: {draft.fileName} ({draft.rawText.length.toLocaleString()} अक्षर)
              </p>
            )}
            <textarea
              value={draft.rawText}
              onChange={(e) => updateDraft({ rawText: e.target.value })}
              rows={4}
              placeholder="PDF से निकाला गया पाठ यहां दिखेगा (या आधिकारिक Blueprint PDF का पाठ सीधे पेस्ट करें)..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono leading-relaxed"
            />
          </div>

          {/* Missing Fields Warning */}
          {draft.missingFields.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-100">
              <p className="font-bold mb-1">PDF में ये आधिकारिक जानकारी नहीं मिली (कृपया स्वयं जांच कर भरें):</p>
              <ul className="list-disc pl-5 space-y-0.5">
                {draft.missingFields.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Core Paper Specs */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                विषय कोड (Code)
              </label>
              <input
                type="text"
                value={draft.subjectCode}
                onChange={(e) => updateDraft({ subjectCode: e.target.value })}
                placeholder="जैसे 07"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                थ्योरी अंक (Theory)
              </label>
              <input
                type="number"
                value={draft.totalTheoryMarks || ''}
                onChange={(e) => updateDraft({ totalTheoryMarks: Number(e.target.value) || 0 })}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                सत्रांक (Internal)
              </label>
              <input
                type="number"
                value={draft.internalAssessmentMarks || ''}
                onChange={(e) =>
                  updateDraft({ internalAssessmentMarks: Number(e.target.value) || 0 })
                }
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                समय (मिनट)
              </label>
              <input
                type="number"
                value={draft.durationMinutes || ''}
                onChange={(e) => updateDraft({ durationMinutes: Number(e.target.value) || 0 })}
                placeholder="195"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
            <div className="col-span-2 lg:col-span-1">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                समय लेबल
              </label>
              <input
                type="text"
                value={draft.durationLabel}
                onChange={(e) => updateDraft({ durationLabel: e.target.value })}
                placeholder="3 घंटे 15 मिनट"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          {/* Section-wise Editor */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                खण्ड-वार संरचना (Sections) — योग: {sectionSum} / {draft.totalTheoryMarks || 0} अंक
              </h4>
              <button
                onClick={() =>
                  updateDraft({
                    sections: [...draft.sections, createEmptySection(draft.sections.length)],
                  })
                }
                className="min-h-[36px] px-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                खण्ड जोड़ें
              </button>
            </div>

            {draft.sections.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 italic py-2">
                अभी कोई खण्ड नहीं जुड़ा है। PDF निकालें या "खण्ड जोड़ें" पर क्लिक करें।
              </p>
            ) : (
              <div className="space-y-2">
                {draft.sections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50/70 dark:bg-slate-900/50 space-y-2"
                  >
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      <input
                        type="text"
                        value={sec.code}
                        onChange={(e) => handleSectionChange(idx, { code: e.target.value })}
                        placeholder="कोड (A)"
                        className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
                      />
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) => handleSectionChange(idx, { title: e.target.value })}
                        placeholder="खण्ड शीर्षक"
                        className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      />
                      <select
                        value={sec.questionType}
                        onChange={(e) =>
                          handleSectionChange(idx, {
                            questionType: e.target.value as OfficialQuestionType,
                          })
                        }
                        className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      >
                        {QUESTION_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={sec.questionCount}
                        onChange={(e) =>
                          handleSectionChange(idx, { questionCount: Number(e.target.value) || 0 })
                        }
                        title="प्रश्न संख्या"
                        placeholder="प्रश्न"
                        className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={sec.marksPerQuestion}
                        onChange={(e) =>
                          handleSectionChange(idx, { marksPerQuestion: Number(e.target.value) || 0 })
                        }
                        title="प्रति प्रश्न अंक"
                        placeholder="अंक/प्र."
                        className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-semibold text-blue-700 dark:text-blue-300">
                          कुल: {sec.totalMarks} अंक
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                          अथवा (OR) विकल्प:
                          <input
                            type="number"
                            min={0}
                            value={sec.internalChoiceCount}
                            onChange={(e) =>
                              handleSectionChange(idx, {
                                internalChoiceCount: Number(e.target.value) || 0,
                              })
                            }
                            className="w-14 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sec.isCaseBased}
                            onChange={(e) =>
                              handleSectionChange(idx, { isCaseBased: e.target.checked })
                            }
                          />
                          केस-आधारित
                        </label>
                      </div>
                      <button
                        onClick={() =>
                          updateDraft({ sections: draft.sections.filter((_, i) => i !== idx) })
                        }
                        className="text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        हटाएं
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Chapter Weightage */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                अध्याय-वार अंक भार (यदि आधिकारिक Blueprint में दिया गया हो)
              </h4>
              <button
                onClick={() =>
                  updateDraft({
                    chapterWeightage: [...draft.chapterWeightage, { chapterName: '', marks: 0 }],
                  })
                }
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                + अध्याय जोड़ें
              </button>
            </div>
            {draft.chapterWeightage.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {draft.chapterWeightage.map((cw, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={cw.chapterName}
                      onChange={(e) => handleChapterChange(idx, { chapterName: e.target.value })}
                      placeholder="अध्याय नाम"
                      className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      value={cw.marks}
                      onChange={(e) =>
                        handleChapterChange(idx, { marks: Number(e.target.value) || 0 })
                      }
                      placeholder="अंक"
                      className="w-16 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                    />
                    <button
                      onClick={() =>
                        updateDraft({
                          chapterWeightage: draft.chapterWeightage.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-red-500 p-1 cursor-pointer"
                      aria-label="हटाएं"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* General Instructions */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              सामान्य निर्देश (प्रत्येक निर्देश नई पंक्ति में)
            </label>
            <textarea
              value={instructionsText}
              onChange={(e) => setInstructionsText(e.target.value)}
              rows={3}
              placeholder="उदा. परीक्षार्थी सर्वप्रथम अपने प्रश्न-पत्र पर नामांक अनिवार्यतः लिखें।"
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs leading-relaxed"
            />
          </div>

          {/* Live Validation Summary */}
          {!completeness.valid && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 p-3 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-amber-700 dark:text-amber-300 mb-1">
                Verified सहेजने के लिए शेष जाँच:
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {completeness.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Save Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              onClick={() => handleSave('draft')}
              disabled={saving}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              ड्राफ्ट के रूप में सहेजें
            </button>
            <button
              onClick={() => handleSave('verified')}
              disabled={saving || !completeness.valid}
              className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              सत्यापित (Verified) सहेजें
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A30] p-4 text-xs text-slate-600 dark:text-slate-300">
          केवल अधिकृत प्रशासक (Admin) ही आधिकारिक RBSE 2026–27 Blueprint PDF अपलोड या अपडेट कर सकते हैं। नीचे सभी सत्यापित दस्तावेज़ों की सूची उपलब्ध है।
        </div>
      )}

      {/* Existing Official Blueprints List */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          उपलब्ध आधिकारिक दस्तावेज़ ({blueprints.length})
        </h3>
        {blueprints.length === 0 ? (
          <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-6 text-center space-y-2">
            <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
            <p className="text-sm font-bold text-amber-950 dark:text-amber-100">
              अभी कोई सत्यापित आधिकारिक 2026–27 Blueprint अपलोड नहीं हुआ है।
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-200/90 max-w-lg mx-auto">
              जब तक आधिकारिक Blueprint सत्यापित होकर अपलोड नहीं होता, तब तक "Full Board Model Paper" जनरेटर कोई काल्पनिक बोर्ड पैटर्न नहीं बनाएगा। आप अन्य अभ्यास मोड (Chapter-wise, MCQ, Important Practice) उपयोग कर सकते हैं।
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {blueprints.map((bp) => (
              <div
                key={bp.id}
                className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {bp.sourceTitle || bp.fileName || `${bp.subjectName} Blueprint`}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {bp.subjectName} {bp.subjectCode ? `(${bp.subjectCode})` : ''} · कक्षा 10 ·{' '}
                      {bp.medium === 'en' ? 'English' : 'हिंदी'} · सत्र {bp.session}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                      bp.status === 'verified'
                        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {bp.status === 'verified' ? 'Verified' : 'Draft'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <span>{DOC_KIND_LABELS[bp.docType]}</span>
                  <span>पूर्णांक: {bp.totalTheoryMarks || '—'}</span>
                  <span>समय: {bp.durationLabel || `${bp.durationMinutes} मि.`}</span>
                  <span>खण्ड: {bp.sections.length}</span>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  फ़ाइल: {bp.fileName || 'मैनुअल'} · अद्यतन:{' '}
                  {bp.updatedAtStr ? new Date(bp.updatedAtStr).toLocaleDateString('hi-IN') : '—'}
                </p>

                {isAdmin && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => startEdit(bp)}
                      className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer hover:border-blue-400"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      संपादित / बदलें
                    </button>
                    <button
                      onClick={() => handleDelete(bp)}
                      disabled={deletingId === bp.id}
                      className="min-h-[34px] px-3 rounded-lg border border-red-200 dark:border-red-900/70 text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5 cursor-pointer hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                    >
                      {deletingId === bp.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      हटाएं
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
