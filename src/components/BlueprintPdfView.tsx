import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  Loader2,
  Trash2,
  Eye,
  Wand2,
  CalendarCheck,
} from 'lucide-react';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus';
import type {
  AppState,
  DocType,
  SubjectId,
  UploadedDocument,
} from '../types';
import { extractBlueprintStructure, extractPdfFile } from '../utils/api';
import { downloadTextFile } from '../utils/storage';

interface BlueprintPdfViewProps {
  state: AppState;
  onAddDocument: (doc: UploadedDocument) => void;
  onUpdateDocument: (id: string, patch: Partial<UploadedDocument>) => void;
  onDeleteDocument: (id: string) => void;
  onApplyExamDate: (date: string, note: string) => void;
}

const DOC_TYPE_LABELS: Record<DocType, string> = {
  blueprint: 'आधिकारिक 2027 ब्लूप्रिंट PDF',
  pyq: 'पिछले वर्षों का प्रश्न पत्र (PYQ)',
  syllabus: 'आधिकारिक सिलेबस PDF',
  model_paper: 'मॉडल पेपर PDF',
};

export const BlueprintPdfView: React.FC<BlueprintPdfViewProps> = ({
  state,
  onAddDocument,
  onUpdateDocument,
  onDeleteDocument,
  onApplyExamDate,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<DocType>('blueprint');
  const [subjectId, setSubjectId] = useState<SubjectId | 'all'>('science');
  const [year, setYear] = useState<string>('2026');
  const [useAiOcr, setUseAiOcr] = useState<boolean>(false);
  const [uploading, setUploading] = useState(false);
  const [parsingId, setParsingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewingDocId, setViewingDocId] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualText, setManualText] = useState('');

  const verifiedCount = state.documents.filter(
    (d) => d.docType === 'blueprint' && d.verifiedOfficial
  ).length;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const extracted = await extractPdfFile(file, useAiOcr);
      const doc: UploadedDocument = {
        id: `doc-${Date.now()}`,
        fileName: extracted.fileName,
        docType,
        subjectId,
        year: docType === 'pyq' ? year : '2027',
        sizeBytes: extracted.sizeBytes,
        pageCount: extracted.pageCount,
        method: extracted.method,
        text: extracted.text,
        uploadedAt: new Date().toISOString(),
        verifiedOfficial: docType === 'blueprint' || docType === 'syllabus',
      };
      onAddDocument(doc);
      setViewingDocId(doc.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF प्रोसेस करने में त्रुटि आई।');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleManualSave = () => {
    if (!manualText.trim()) {
      setError('कृपया दस्तावेज़ का पाठ पेस्ट करें।');
      return;
    }
    setError(null);
    const doc: UploadedDocument = {
      id: `doc-${Date.now()}`,
      fileName: manualTitle.trim() || `${DOC_TYPE_LABELS[docType]} (पेस्ट किया गया पाठ)`,
      docType,
      subjectId,
      year: docType === 'pyq' ? year : '2027',
      sizeBytes: new Blob([manualText]).size,
      pageCount: 1,
      method: 'manual-paste',
      text: manualText.trim(),
      uploadedAt: new Date().toISOString(),
      verifiedOfficial: false,
    };
    onAddDocument(doc);
    setManualTitle('');
    setManualText('');
    setManualOpen(false);
    setViewingDocId(doc.id);
  };

  const handleExtractStructure = async (doc: UploadedDocument) => {
    setError(null);
    setParsingId(doc.id);
    try {
      const subjectLabel = doc.subjectId === 'all' ? 'सभी विषय' : SUBJECT_MAP[doc.subjectId].name;
      const res = await extractBlueprintStructure({
        docType: doc.docType,
        subject: subjectLabel,
        text: doc.text,
      });
      onUpdateDocument(doc.id, { structured: res.structured });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'संरचना निकालने में त्रुटि आई।');
    } finally {
      setParsingId(null);
    }
  };

  const viewingDoc = state.documents.find((d) => d.id === viewingDocId) || null;

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          आधिकारिक ब्लूप्रिंट और PDF मैनेजर
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          RBSE 2027 का आधिकारिक ब्लूप्रिंट, सिलेबस, मॉडल पेपर और पिछले 5 वर्षों के प्रश्न पत्र PDF यहाँ अपलोड करें।
        </p>
      </div>

      {/* Honest Verification Status */}
      {verifiedCount === 0 ? (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
              Official 2027 blueprint not uploaded or verified.
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-200/90 mt-0.5 leading-relaxed">
              हम कभी भी कोई फर्जी या काल्पनिक RBSE 2027 ब्लूप्रिंट, अंक वितरण या अध्याय भार नहीं दिखाते। जब आप आधिकारिक PDF अपलोड करेंगे, तभी उसे प्राथमिक स्रोत माना जाएगा।
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/30 p-4 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
              {verifiedCount} आधिकारिक ब्लूप्रिंट सक्रिय हैं
            </p>
            <p className="text-xs text-emerald-800 dark:text-emerald-200/90 mt-0.5">
              नीचे प्रत्येक दस्तावेज़ की निकाली गई संरचना (अंक, अध्याय भार, प्रश्न प्रकार) देखें या सत्यापन बदलें।
            </p>
          </div>
        </div>
      )}

      {/* Upload Box */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          नया PDF दस्तावेज़ अपलोड करें
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              दस्तावेज़ का प्रकार
            </label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocType)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
            >
              {Object.entries(DOC_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              विषय
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value as SubjectId | 'all')}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="all">सभी विषय (संयुक्त PDF)</option>
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {docType === 'pyq' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                प्रश्न पत्र वर्ष
              </label>
              <select
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                {['2026', '2025', '2024', '2023', '2022', '2021', '2020'].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={useAiOcr}
            onChange={(e) => setUseAiOcr(e.target.checked)}
            className="w-4 h-4 accent-purple-600 rounded"
          />
          स्कैन की गई या पुरानी हिंदी फ़ॉन्ट PDF के लिए स्मार्ट AI OCR उपयोग करें (अधिकतम 8 MB)
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:opacity-95 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
            {uploading ? 'PDF से पाठ निकाला जा रहा है...' : 'PDF फ़ाइल चुनें और अपलोड करें'}
          </button>

          <button
            onClick={() => setManualOpen((v) => !v)}
            className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:border-blue-400 cursor-pointer"
          >
            या सीधे टेक्स्ट पेस्ट करें
          </button>
        </div>

        {manualOpen && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="दस्तावेज़ का नाम (जैसे: RBSE विज्ञान 2027 ब्लूप्रिंट)"
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
            />
            <textarea
              rows={5}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="यहाँ ब्लूप्रिंट या प्रश्न पत्र का पाठ पेस्ट करें..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm"
            />
            <button
              onClick={handleManualSave}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer"
            >
              दस्तावेज़ सहेजें
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-800 dark:text-red-200">
            {error}
          </div>
        )}
      </div>

      {/* Uploaded Documents List */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          अपलोड किए गए दस्तावेज़ ({state.documents.length})
        </h2>

        {state.documents.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
            <FileText className="w-10 h-10 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              अभी कोई PDF अपलोड नहीं किया गया है
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              आधिकारिक RBSE 2027 ब्लूप्रिंट या पिछले प्रश्न पत्र अपलोड करके तुरंत टेक्स्ट निकालें और विश्लेषण करें।
            </p>
          </div>
        ) : (
          state.documents.map((doc) => {
            const subLabel =
              doc.subjectId === 'all' ? 'सभी विषय' : SUBJECT_MAP[doc.subjectId].name;
            return (
              <div
                key={doc.id}
                className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{DOC_TYPE_LABELS[doc.docType]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{subLabel}</span>
                      {doc.year && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">वर्ष {doc.year}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{doc.method === 'ai-ocr' ? 'AI OCR' : doc.method === 'manual-paste' ? 'पेस्ट पाठ' : 'टेक्स्ट लेयर'}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1 break-words">
                      {doc.fileName}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(doc.docType === 'blueprint' || doc.docType === 'syllabus' || doc.docType === 'model_paper') && (
                      <button
                        onClick={() => handleExtractStructure(doc)}
                        disabled={parsingId === doc.id}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {parsingId === doc.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Wand2 className="w-3.5 h-3.5" />
                        )}
                        {parsingId === doc.id ? 'विश्लेषण जारी...' : 'संरचना निकालें'}
                      </button>
                    )}

                    <button
                      onClick={() => setViewingDocId(viewingDocId === doc.id ? null : doc.id)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      पाठ देखें
                    </button>

                    <button
                      onClick={() =>
                        downloadTextFile(`${doc.fileName.replace(/\.pdf$/i, '')}-text.txt`, doc.text)
                      }
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                      aria-label="पाठ डाउनलोड करें"
                    >
                      <Download className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => onDeleteDocument(doc.id)}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      aria-label="दस्तावेज़ हटाएँ"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {doc.docType === 'blueprint' && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(doc.verifiedOfficial)}
                      onChange={(e) =>
                        onUpdateDocument(doc.id, { verifiedOfficial: e.target.checked })
                      }
                      className="w-4 h-4 accent-emerald-600 rounded"
                    />
                    यह आधिकारिक RBSE 2027 दस्तावेज़ है (सत्यापित प्राथमिक स्रोत के रूप में उपयोग करें)
                  </label>
                )}

                {/* Extracted Structured Blueprint View */}
                {doc.structured && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        दस्तावेज़ से निकाली गई संरचना (स्रोत: अपलोड PDF)
                      </p>
                      <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                        {doc.structured.totalMarks ? `कुल अंक: ${doc.structured.totalMarks}` : ''}
                        {doc.structured.duration ? ` · समय: ${doc.structured.duration}` : ''}
                      </div>
                    </div>

                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {doc.structured.summary}
                    </p>

                    {doc.structured.examDateFound && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 p-3 text-xs">
                        <span className="text-blue-900 dark:text-blue-100">
                          दस्तावेज़ में मिली परीक्षा तिथि: <strong>{doc.structured.examDateFound}</strong>
                        </span>
                        <button
                          onClick={() =>
                            onApplyExamDate(
                              doc.structured!.examDateFound!,
                              doc.fileName
                            )
                          }
                          className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-300 hover:underline cursor-pointer"
                        >
                          <CalendarCheck className="w-4 h-4" />
                          काउंटडाउन में लगाएँ
                        </button>
                      </div>
                    )}

                    {doc.structured.chapterWeightage.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                              <th className="py-2 pr-3 font-semibold">अध्याय</th>
                              <th className="py-2 px-3 font-semibold">अंक</th>
                              <th className="py-2 pl-3 font-semibold">प्रश्न संख्या</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                            {doc.structured.chapterWeightage.map((cw, i) => (
                              <tr key={i}>
                                <td className="py-2 pr-3 text-slate-800 dark:text-slate-200">
                                  {cw.chapterName}
                                </td>
                                <td className="py-2 px-3 font-mono tabular-nums font-semibold">
                                  {cw.marks}
                                </td>
                                <td className="py-2 pl-3 font-mono tabular-nums">
                                  {cw.questionCount ?? '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {doc.structured.questionFormatBreakdown.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {doc.structured.questionFormatBreakdown.map((qf, i) => (
                          <div
                            key={i}
                            className="rounded-lg bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-700 p-3 text-xs"
                          >
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {qf.category}
                            </p>
                            <p className="text-slate-600 dark:text-slate-400 tabular-nums mt-0.5">
                              प्रश्न: {qf.count}
                              {qf.marksEach ? ` · प्रति प्रश्न: ${qf.marksEach} अंक` : ''}
                              {qf.totalMarks ? ` · कुल: ${qf.totalMarks}` : ''}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {doc.structured.missingInfoWarnings.length > 0 && (
                      <div className="text-xs text-amber-800 dark:text-amber-300 space-y-1">
                        <p className="font-semibold">दस्तावेज़ में अनुपलब्ध जानकारी:</p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {doc.structured.missingInfoWarnings.map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {viewingDoc?.id === doc.id && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 max-h-72 overflow-y-auto">
                    <p className="text-xs text-slate-500 mb-2 tabular-nums">
                      निकाला गया पाठ ({doc.text.length.toLocaleString('en-IN')} अक्षर)
                    </p>
                    <pre className="text-xs whitespace-pre-wrap font-sans text-slate-800 dark:text-slate-200 leading-relaxed">
                      {doc.text}
                    </pre>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
