import type {
  MockQuestion,
  PracticeQuestion,
  PyqAnalysisResult,
  QuestionCategory,
  StructuredBlueprint,
  SubjectId,
  TeacherMode,
  UploadedDocument,
} from '../types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `सर्वर त्रुटि (${res.status})। कृपया पुनः प्रयास करें।`);
  }
  return data;
}

export async function checkHealth(): Promise<{ ok: boolean; aiConfigured: boolean }> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, aiConfigured: false };
    return (await res.json()) as { ok: boolean; aiConfigured: boolean };
  } catch {
    return { ok: false, aiConfigured: false };
  }
}

export async function extractPdfFile(
  file: File,
  useAiOcr = false
): Promise<{
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  method: 'text-layer' | 'ai-ocr';
  charCount: number;
  text: string;
}> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('useAiOcr', String(useAiOcr));

  const res = await fetch('/api/pdf/extract', {
    method: 'POST',
    body: formData,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    fileName?: string;
    sizeBytes?: number;
    pageCount?: number;
    method?: 'text-layer' | 'ai-ocr';
    charCount?: number;
    text?: string;
  };
  if (!res.ok || !data.text) {
    throw new Error(data.error || 'PDF से पाठ नहीं निकाला जा सका।');
  }
  return {
    fileName: data.fileName || file.name,
    sizeBytes: data.sizeBytes || file.size,
    pageCount: data.pageCount || 0,
    method: data.method || 'text-layer',
    charCount: data.charCount || data.text.length,
    text: data.text,
  };
}

export async function askAiTeacher(payload: {
  question: string;
  subject: string;
  chapter?: string;
  mode: TeacherMode;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  blueprintContext?: string;
}): Promise<{ answer: string }> {
  return postJson<{ answer: string }>('/api/ai/teacher', payload);
}

export async function generateImportantQuestions(payload: {
  subject: string;
  chapter: string;
  category: QuestionCategory;
  count: number;
  blueprintContext?: string;
}): Promise<{
  source: 'blueprint-assisted-ai' | 'ai-practice';
  hasBlueprint: boolean;
  questions: Array<Omit<PracticeQuestion, 'id' | 'sourceLabel'>>;
}> {
  return postJson('/api/ai/generate-questions', payload);
}

export async function generateRevisionNotes(payload: {
  subject: string;
  chapter: string;
  context?: string;
}): Promise<{ notes: string; subject: string; chapter: string }> {
  return postJson('/api/ai/generate-notes', payload);
}

export async function generateMockTest(payload: {
  subject: string;
  chapters: string[];
  testType: 'chapter' | 'subject' | 'full';
  questionCount: number;
  blueprintContext?: string;
}): Promise<{
  title: string;
  hasBlueprint: boolean;
  questions: Array<Omit<MockQuestion, 'id'>>;
}> {
  return postJson('/api/ai/generate-mock-test', payload);
}

export async function analyzePyqPapers(payload: {
  subject: string;
  papers: Array<{ year: string; fileName: string; text: string }>;
}): Promise<{
  analysis: Omit<PyqAnalysisResult, 'subjectId' | 'analyzedAt' | 'paperCount'>;
  paperCount: number;
}> {
  return postJson('/api/ai/analyze-pyq', payload);
}

export async function extractBlueprintStructure(payload: {
  docType: UploadedDocument['docType'];
  subject: string;
  text: string;
}): Promise<{ structured: StructuredBlueprint }> {
  return postJson('/api/ai/extract-blueprint', payload);
}

export function getBlueprintContextForSubject(
  documents: UploadedDocument[],
  subjectId: SubjectId
): string {
  const matched = documents.filter(
    (d) =>
      (d.docType === 'blueprint' || d.docType === 'syllabus' || d.docType === 'model_paper') &&
      (d.subjectId === subjectId || d.subjectId === 'all')
  );
  if (matched.length === 0) return '';
  return matched
    .slice(0, 2)
    .map((d) => {
      const header = `[दस्तावेज़: ${d.docType} | फ़ाइल: ${d.fileName}]`;
      const summary = d.structured ? `\nसारांश: ${d.structured.summary}` : '';
      return `${header}${summary}\n${d.text.slice(0, 1800)}`;
    })
    .join('\n\n');
}

export async function extractOfficialBlueprintApi(payload: {
  text: string;
  subjectName: string;
  session: string;
  medium: 'hi' | 'en';
  docType: 'blueprint' | 'syllabus' | 'model_paper' | 'marking_scheme';
}): Promise<{
  extracted: {
    subjectCode?: string;
    totalTheoryMarks?: number;
    internalAssessmentMarks?: number;
    durationMinutes?: number;
    durationLabel?: string;
    sections?: Array<{
      code: string;
      title: string;
      questionType: string;
      questionCount: number;
      marksPerQuestion: number;
      totalMarks: number;
      internalChoiceCount?: number;
      isCaseBased?: boolean;
      instructions?: string;
    }>;
    chapterWeightage?: Array<{ chapterName: string; marks: number; questionCount?: number }>;
    competencyWeightage?: Array<{ competency: string; percent?: number; marks?: number }>;
    difficultyDistribution?: { easy?: number; medium?: number; hard?: number };
    generalInstructions?: string[];
    missingFields?: string[];
  };
}> {
  return postJson('/api/ai/extract-official-blueprint', payload);
}

export async function generateBlueprintPaperApi(payload: {
  subjectId: SubjectId;
  subjectName: string;
  subjectCode?: string;
  medium: 'hi' | 'en';
  paperMode: string;
  session: string;
  difficultyLevel: string;
  selectedChapters: string[];
  blueprint: Record<string, unknown> | null;
  referenceText?: string;
}): Promise<{
  paper: Omit<import('../types').GeneratedPaperRecord, 'id' | 'ownerId'>;
}> {
  return postJson('/api/ai/generate-blueprint-paper', payload);
}

export async function regenerateAnswerKeyApi(payload: {
  subjectName: string;
  medium: 'hi' | 'en';
  questions: Array<{ number: number; type: string; question: string; options?: string[]; marks: number }>;
}): Promise<{
  answerKey: Array<{
    questionNumber: number;
    correctOptionIndex?: number;
    correctAnswer: string;
    detailedSolution: string;
    markingPoints: string[];
    alternativeAcceptable?: string;
  }>;
}> {
  return postJson('/api/ai/regenerate-answer-key', payload);
}
