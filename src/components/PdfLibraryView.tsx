import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  FolderOpen,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { CHAPTERS, SUBJECTS } from '../data/syllabus';
import {
  createCentralPdfRecord,
  deleteCentralPdfFile,
  deleteCentralPdfRecord,
  formatFileSize,
  isSafeHttpsUrl,
  subscribeCentralPdfs,
  triggerPdfDownload,
  updateCentralPdfRecord,
  uploadCentralPdfFile,
  validatePdfFile,
} from '../firebase/libraryService';
import { checkIsAdminUser } from '../firebase/paperService';
import {
  CENTRAL_PDF_CATEGORIES,
  type CentralPdfCategory,
  type CentralPdfMedium,
  type CentralPdfRecord,
  type CentralPdfVisibility,
  type SubjectId,
} from '../types';

interface PdfLibraryViewProps {
  authUser: User;
}

const MEDIUM_LABELS: Record<CentralPdfMedium, string> = {
  hi: 'हिंदी माध्यम',
  en: 'English Medium',
  both: 'द्विभाषी (Hindi + English)',
};

const CATEGORY_MAP = CENTRAL_PDF_CATEGORIES.reduce<
  Record<CentralPdfCategory, { labelHi: string; labelEn: string }>
>((acc, item) => {
  acc[item.id] = { labelHi: item.labelHi, labelEn: item.labelEn };
  return acc;
}, {} as Record<CentralPdfCategory, { labelHi: string; labelEn: string }>);

interface FormState {
  title: string;
  description: string;
  category: CentralPdfCategory;
  subjectId: SubjectId | 'all';
  chapter: string;
  medium: CentralPdfMedium;
  session: string;
  visibility: CentralPdfVisibility;
}

const DEFAULT_FORM: FormState = {
  title: '',
  description: '',
  category: 'notes',
  subjectId: 'science',
  chapter: '',
  medium: 'hi',
  session: '2026-27',
  visibility: 'published',
};

export const PdfLibraryView: React.FC<PdfLibraryViewProps> = ({ authUser }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [roleReady, setRoleReady] = useState(false);

  const [pdfs, setPdfs] = useState<CentralPdfRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Student filters
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CentralPdfCategory | 'all'>('all');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [mediumFilter, setMediumFilter] = useState<CentralPdfMedium | 'all'>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<CentralPdfVisibility | 'all'>('all');

  // Admin panel state
  const [showAdminForm, setShowAdminForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CentralPdfRecord | null>(null);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Determine admin status strictly via verified Firebase Auth check
  useEffect(() => {
    let active = true;
    setRoleReady(false);
    checkIsAdminUser(authUser)
      .then((flag) => {
        if (!active) return;
        setIsAdmin(flag);
      })
      .catch(() => {
        if (!active) return;
        setIsAdmin(false);
      })
      .finally(() => {
        if (active) setRoleReady(true);
      });
    return () => {
      active = false;
    };
  }, [authUser]);

  // Real-time Firestore subscription — instant updates for all authenticated students
  useEffect(() => {
    if (!roleReady) return;
    setLoadingList(true);
    setListError(null);
    const unsub = subscribeCentralPdfs(
      isAdmin,
      (items) => {
        setPdfs(items);
        setLoadingList(false);
      },
      (msg) => {
        setListError(msg);
        setLoadingList(false);
      }
    );
    return () => unsub();
  }, [isAdmin, roleReady]);

  const chapterSuggestions = useMemo(() => {
    if (form.subjectId === 'all') return [];
    return CHAPTERS.filter((c) => c.subjectId === form.subjectId);
  }, [form.subjectId]);

  const filteredPdfs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return pdfs.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (subjectFilter !== 'all' && item.subjectId !== subjectFilter && item.subjectId !== 'all') {
        return false;
      }
      if (mediumFilter !== 'all' && item.medium !== mediumFilter && item.medium !== 'both') {
        return false;
      }
      if (isAdmin && visibilityFilter !== 'all' && item.visibility !== visibilityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        item.subjectName.toLowerCase().includes(q) ||
        item.chapter.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q)
      );
    });
  }, [pdfs, searchTerm, categoryFilter, subjectFilter, mediumFilter, visibilityFilter, isAdmin]);

  const openNewUpload = () => {
    setEditingRecord(null);
    setForm(DEFAULT_FORM);
    setSelectedFile(null);
    setUploadPct(0);
    setFeedback(null);
    setShowAdminForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEdit = (record: CentralPdfRecord) => {
    setEditingRecord(record);
    setForm({
      title: record.title,
      description: record.description || '',
      category: record.category,
      subjectId: record.subjectId,
      chapter: record.chapter,
      medium: record.medium,
      session: record.session || '2026-27',
      visibility: record.visibility,
    });
    setSelectedFile(null);
    setUploadPct(0);
    setFeedback(null);
    setShowAdminForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeForm = () => {
    setShowAdminForm(false);
    setEditingRecord(null);
    setSelectedFile(null);
    setUploadPct(0);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validatePdfFile(file);
    if (err) {
      setFeedback({ type: 'err', text: err });
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setFeedback(null);
    setSelectedFile(file);
    if (!form.title.trim()) {
      setForm((prev) => ({
        ...prev,
        title: file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim(),
      }));
    }
  };

  const handleSavePdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setFeedback(null);

    if (!form.title.trim()) {
      setFeedback({ type: 'err', text: 'कृपया PDF शीर्षक (Title) दर्ज करें।' });
      return;
    }
    if (!editingRecord && !selectedFile) {
      setFeedback({ type: 'err', text: 'कृपया अपलोड करने के लिए एक PDF फ़ाइल चुनें।' });
      return;
    }

    const subjectName =
      form.subjectId === 'all'
        ? 'सभी विषय'
        : SUBJECTS.find((s) => s.id === form.subjectId)?.name || form.subjectId;

    setUploading(true);
    setUploadPct(0);

    try {
      if (editingRecord) {
        let filePatch: Partial<CentralPdfRecord> = {};
        let oldStoragePath = '';
        if (selectedFile) {
          const uploaded = await uploadCentralPdfFile(editingRecord.id, selectedFile, setUploadPct);
          oldStoragePath = editingRecord.storagePath;
          filePatch = uploaded;
        }

        await updateCentralPdfRecord(editingRecord.id, {
          title: form.title.trim(),
          description: form.description.trim(),
          category: form.category,
          subjectId: form.subjectId,
          subjectName,
          chapter: form.chapter.trim(),
          medium: form.medium,
          session: form.session.trim(),
          visibility: form.visibility,
          ...filePatch,
        });

        if (oldStoragePath && filePatch.storagePath && oldStoragePath !== filePatch.storagePath) {
          await deleteCentralPdfFile(oldStoragePath);
        }

        setFeedback({
          type: 'ok',
          text: selectedFile
            ? 'PDF फ़ाइल और विवरण सफलतापूर्वक बदल दिए गए। सभी विद्यार्थियों को अब नवीनतम PDF दिखेगा।'
            : 'PDF विवरण सफलतापूर्वक अपडेट किया गया।',
        });
        closeForm();
      } else if (selectedFile) {
        const newId = `pdf_${form.category}_${Date.now()}`;
        const uploaded = await uploadCentralPdfFile(newId, selectedFile, setUploadPct);
        const nowStr = new Date().toISOString();

        await createCentralPdfRecord({
          id: newId,
          title: form.title.trim(),
          description: form.description.trim(),
          category: form.category,
          subjectId: form.subjectId,
          subjectName,
          classLevel: '10',
          chapter: form.chapter.trim(),
          medium: form.medium,
          session: form.session.trim(),
          fileName: uploaded.fileName,
          fileSizeBytes: uploaded.fileSizeBytes,
          storagePath: uploaded.storagePath,
          downloadUrl: uploaded.downloadUrl,
          visibility: form.visibility,
          uploadedByUid: authUser.uid,
          uploadedAtStr: nowStr,
          updatedAtStr: nowStr,
        });

        setFeedback({
          type: 'ok',
          text:
            form.visibility === 'published'
              ? 'नया PDF सफलतापूर्वक अपलोड और प्रकाशित हो गया! अब यह सभी विद्यार्थियों को लाइव उपलब्ध है।'
              : 'PDF ड्राफ्ट (Unpublished) के रूप में सहेजा गया। प्रकाशित करने पर यह विद्यार्थियों को दिखेगा।',
        });
        closeForm();
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'PDF अपलोड/सहेजने में त्रुटि आई।',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleToggleVisibility = async (record: CentralPdfRecord) => {
    if (!isAdmin) return;
    setActionBusyId(record.id);
    setFeedback(null);
    const next: CentralPdfVisibility =
      record.visibility === 'published' ? 'unpublished' : 'published';
    try {
      await updateCentralPdfRecord(record.id, { visibility: next });
      setFeedback({
        type: 'ok',
        text:
          next === 'published'
            ? `"${record.title}" प्रकाशित कर दिया गया — अब सभी विद्यार्थी इसे देख सकते हैं।`
            : `"${record.title}" अप्रकाशित (Unpublished) किया गया।`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'स्थिति बदलने में समस्या आई।',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDelete = async (record: CentralPdfRecord) => {
    if (!isAdmin) return;
    setActionBusyId(record.id);
    setFeedback(null);
    try {
      await deleteCentralPdfRecord(record);
      setConfirmDeleteId(null);
      setFeedback({ type: 'ok', text: `"${record.title}" सफलतापूर्वक हटाया गया।` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'PDF हटाने में समस्या आई।',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDownload = (record: CentralPdfRecord) => {
    try {
      triggerPdfDownload(record);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'PDF डाउनलोड शुरू नहीं हो सका।',
      });
    }
  };

  const publishedCount = pdfs.filter((p) => p.visibility === 'published').length;
  const unpublishedCount = pdfs.filter((p) => p.visibility === 'unpublished').length;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 text-white p-5 sm:p-7 shadow-lg shadow-blue-600/15">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2.5">
              <FolderOpen className="w-6 h-6 shrink-0" />
              केंद्रीय PDF लाइब्रेरी (Central PDF Library)
            </h1>
            <p className="text-sm text-blue-100">
              नोट्स, पिछले वर्षों के पेपर, मॉडल पेपर, आधिकारिक Blueprint, महत्वपूर्ण प्रश्न और अभ्यास सामग्री — सभी एक स्थान पर।
            </p>
            <p className="text-xs text-blue-100/85">
              कक्षा 10 RBSE · नए PDF बिना किसी ऐप अपडेट के तुरंत उपलब्ध हो जाते हैं।
            </p>
          </div>

          {isAdmin && (
            <button
              onClick={openNewUpload}
              className="min-h-[44px] px-5 rounded-xl bg-white text-blue-700 hover:bg-blue-50 text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              नया PDF अपलोड करें
            </button>
          )}
        </div>
      </div>

      {/* Admin Status Strip */}
      {isAdmin && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-indigo-950 dark:text-indigo-100">
            <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>
              <strong>Admin PDF Management सक्रिय:</strong> आप PDF अपलोड, संपादित, प्रतिस्थापित (Replace), प्रकाशित/अप्रकाशित और हटा सकते हैं।
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300">
              प्रकाशित: {publishedCount}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
              अप्रकाशित: {unpublishedCount}
            </span>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-sm flex items-start justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100'
              : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{feedback.text}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800 dark:hover:text-white shrink-0 cursor-pointer"
            aria-label="बंद करें"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Admin-Only Upload / Edit Form */}
      {isAdmin && showAdminForm && (
        <form
          onSubmit={handleSavePdf}
          className="rounded-2xl bg-white dark:bg-[#131A30] border-2 border-indigo-200 dark:border-indigo-800 p-5 sm:p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {editingRecord ? 'PDF संपादित / प्रतिस्थापित (Replace) करें' : 'नया केंद्रीय PDF अपलोड करें'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                फ़ाइल Firebase Storage में और मेटाडेटा Firestore में सुरक्षित रूप से सहेजा जाएगा (अधिकतम 25 MB, केवल .pdf)।
              </p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="बंद करें"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2 lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                PDF शीर्षक (Title) *
              </label>
              <input
                type="text"
                required
                maxLength={200}
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="उदा. विज्ञान अध्याय 1 - रासायनिक अभिक्रियाएँ पूर्ण नोट्स"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                श्रेणी (Category) *
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((p) => ({ ...p, category: e.target.value as CentralPdfCategory }))
                }
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                {CENTRAL_PDF_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.labelHi} ({c.labelEn})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                विषय (Subject) *
              </label>
              <select
                value={form.subjectId}
                onChange={(e) =>
                  setForm((p) => ({ ...p, subjectId: e.target.value as SubjectId | 'all' }))
                }
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                <option value="all">सभी विषय (All Subjects)</option>
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.englishName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                अध्याय (Chapter)
              </label>
              <input
                type="text"
                list="rbse-chapter-suggestions"
                maxLength={200}
                value={form.chapter}
                onChange={(e) => setForm((p) => ({ ...p, chapter: e.target.value }))}
                placeholder="जैसे: अध्याय 1 या संपूर्ण पाठ्यक्रम"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
              <datalist id="rbse-chapter-suggestions">
                {chapterSuggestions.map((ch) => (
                  <option key={ch.id} value={ch.title} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                माध्यम (Medium) *
              </label>
              <select
                value={form.medium}
                onChange={(e) =>
                  setForm((p) => ({ ...p, medium: e.target.value as CentralPdfMedium }))
                }
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                <option value="hi">हिंदी माध्यम</option>
                <option value="en">English Medium</option>
                <option value="both">द्विभाषी (Hindi + English)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                कक्षा (Class)
              </label>
              <input
                type="text"
                value="कक्षा 10 (RBSE)"
                disabled
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900/50 text-sm opacity-80"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                सत्र (Session)
              </label>
              <input
                type="text"
                maxLength={20}
                value={form.session}
                onChange={(e) => setForm((p) => ({ ...p, session: e.target.value }))}
                placeholder="2026-27"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                दृश्यता स्थिति (Visibility) *
              </label>
              <select
                value={form.visibility}
                onChange={(e) =>
                  setForm((p) => ({ ...p, visibility: e.target.value as CentralPdfVisibility }))
                }
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                <option value="published">Published (सभी छात्रों को दिखे)</option>
                <option value="unpublished">Unpublished (केवल Admin ड्राफ्ट)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              संक्षिप्त विवरण (वैकल्पिक)
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="इस PDF की मुख्य सामग्री या छात्रों के लिए निर्देश..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>

          {/* File Picker */}
          <div className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {editingRecord
                  ? 'नई PDF चुनें (वैकल्पिक — पुरानी फ़ाइल बदलने के लिए)'
                  : 'PDF फ़ाइल चुनें (.pdf, अधिकतम 25 MB) *'}
              </p>
              {selectedFile ? (
                <p className="text-xs text-emerald-700 dark:text-emerald-300 truncate">
                  चयनित: {selectedFile.name} ({formatFileSize(selectedFile.size)})
                </p>
              ) : editingRecord ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  वर्तमान फ़ाइल: {editingRecord.fileName} ({formatFileSize(editingRecord.fileSizeBytes)})
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  अपलोड होने के बाद यह तुरंत सभी छात्रों के लिए उपलब्ध हो जाएगी।
                </p>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="min-h-[42px] px-4 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-950 text-blue-700 dark:text-blue-300 text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
            >
              <FileUp className="w-4 h-4" />
              {selectedFile ? 'फ़ाइल बदलें' : editingRecord ? 'PDF प्रतिस्थापित करें' : 'PDF चुनें'}
            </button>
          </div>

          {/* Live Upload Progress Bar */}
          {uploading && uploadPct > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold text-blue-700 dark:text-blue-300">
                <span>अपलोड हो रहा है...</span>
                <span className="tabular-nums">{uploadPct}%</span>
              </div>
              <progress
                value={uploadPct}
                max={100}
                className="w-full h-2.5 rounded-full overflow-hidden accent-blue-600"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={closeForm}
              disabled={uploading}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              रद्द करें
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:opacity-95 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  सहेजा जा रहा है...
                </>
              ) : editingRecord ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  अपडेट सहेजें
                </>
              ) : (
                <>
                  <FileUp className="w-4 h-4" />
                  अपलोड करें
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-4 space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="शीर्षक, अध्याय या विषय खोजें..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as SubjectId | 'all')}
            aria-label="विषय फ़िल्टर"
            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          >
            <option value="all">सभी विषय</option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={mediumFilter}
            onChange={(e) => setMediumFilter(e.target.value as CentralPdfMedium | 'all')}
            aria-label="माध्यम फ़िल्टर"
            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          >
            <option value="all">सभी माध्यम</option>
            <option value="hi">हिंदी माध्यम</option>
            <option value="en">English Medium</option>
            <option value="both">द्विभाषी</option>
          </select>
        </div>

        {/* 6 Category Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setCategoryFilter('all')}
            className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white border-transparent'
                : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
            }`}
          >
            सभी ({pdfs.length})
          </button>
          {CENTRAL_PDF_CATEGORIES.map((cat) => {
            const count = pdfs.filter((p) => p.category === cat.id).length;
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setCategoryFilter(cat.id)}
                className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white border-transparent'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                }`}
              >
                {cat.labelHi} ({count})
              </button>
            );
          })}

          {isAdmin && (
            <select
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value as CentralPdfVisibility | 'all')}
              aria-label="दृश्यता फ़िल्टर"
              className="ml-auto min-h-[34px] px-3 rounded-full border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 text-xs font-semibold text-indigo-800 dark:text-indigo-200"
            >
              <option value="all">सभी स्थिति</option>
              <option value="published">केवल Published</option>
              <option value="unpublished">केवल Unpublished</option>
            </select>
          )}
        </div>
      </div>

      {/* Loading / Error / Empty / Grid */}
      {!roleReady || loadingList ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
          <p className="text-sm font-medium">केंद्रीय PDF लाइब्रेरी लोड हो रही है...</p>
        </div>
      ) : listError ? (
        <div className="rounded-2xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-6 text-center space-y-2">
          <AlertTriangle className="w-8 h-8 text-red-600 mx-auto" />
          <p className="text-sm font-bold text-red-900 dark:text-red-100">{listError}</p>
          <button
            onClick={() => window.location.reload()}
            className="min-h-[38px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            पुनः प्रयास करें
          </button>
        </div>
      ) : filteredPdfs.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
          <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-base font-bold text-slate-800 dark:text-slate-100">
            कोई प्रकाशित PDF नहीं मिला
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {pdfs.length === 0
              ? isAdmin
                ? 'अपनी पहली PDF अपलोड करने के लिए ऊपर "नया PDF अपलोड करें" बटन दबाएं।'
                : 'Admin द्वारा नया अध्ययन PDF प्रकाशित होते ही वह यहाँ अपने आप दिखाई देगा।'
              : 'कृपया खोज शब्द या फ़िल्टर बदलकर पुनः देखें।'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPdfs.map((item) => {
            const catMeta = CATEGORY_MAP[item.category];
            const safeUrl = isSafeHttpsUrl(item.downloadUrl);
            const isBusy = actionBusyId === item.id;
            return (
              <article
                key={item.id}
                className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 hover:border-blue-400/70 dark:hover:border-blue-500/60 p-5 flex flex-col gap-3 transition-all shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600/12 to-purple-600/15 dark:from-blue-500/25 dark:to-purple-500/25 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {catMeta?.labelHi || item.category} · {item.subjectName} · कक्षा {item.classLevel}
                      </p>
                    </div>
                  </div>
                  {isAdmin && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                        item.visibility === 'published'
                          ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                          : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {item.visibility === 'published' ? 'Published' : 'Unpublished'}
                    </span>
                  )}
                </div>

                {item.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                    {item.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {item.chapter && <span>अध्याय: {item.chapter}</span>}
                  <span>माध्यम: {MEDIUM_LABELS[item.medium]}</span>
                  <span>आकार: {formatFileSize(item.fileSizeBytes)}</span>
                  <span>
                    अपलोड: {item.uploadedAtStr ? new Date(item.uploadedAtStr).toLocaleDateString('hi-IN') : '—'}
                  </span>
                </div>

                <div className="mt-auto pt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800">
                  {safeUrl ? (
                    <>
                      <a
                        href={item.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        देखें
                      </a>
                      <button
                        onClick={() => handleDownload(item)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        डाउनलोड PDF
                      </button>
                    </>
                  ) : (
                    <span className="text-xs text-red-600 font-medium">
                      डाउनलोड लिंक उपलब्ध नहीं है
                    </span>
                  )}

                  {isAdmin && (
                    <div className="ml-auto flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => handleToggleVisibility(item)}
                        disabled={isBusy}
                        title={item.visibility === 'published' ? 'Unpublish करें' : 'Publish करें'}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer hover:border-blue-400 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : item.visibility === 'published' ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {item.visibility === 'published' ? 'छुपाएं' : 'प्रकाशित'}
                        </span>
                      </button>
                      <button
                        onClick={() => openEdit(item)}
                        disabled={isBusy}
                        title="संपादित / Replace करें"
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer hover:border-blue-400 disabled:opacity-50"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => handleDelete(item)}
                            disabled={isBusy}
                            className="min-h-[34px] px-2.5 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            हटाएं
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] cursor-pointer"
                          >
                            नहीं
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(item.id)}
                          disabled={isBusy}
                          title="हटाएं"
                          className="min-h-[36px] px-2.5 rounded-lg border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 inline-flex items-center cursor-pointer hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
