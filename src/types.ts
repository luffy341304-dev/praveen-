export type NavTab =
  | 'dashboard'
  | 'subjects'
  | 'sst'
  | 'questions'
  | 'ai-teacher'
  | 'mock-test'
  | 'paper-generator'
  | 'pdf-library'
  | 'blueprint'
  | 'pyq'
  | 'planner'
  | 'analytics'
  | 'settings';

export type SubjectId =
  | 'hindi'
  | 'english'
  | 'maths'
  | 'science'
  | 'sst'
  | 'sanskrit';

export type SstBranch =
  | 'history'
  | 'geography'
  | 'polity'
  | 'economics';

export type ChapterStatus = 'not_started' | 'in_progress' | 'completed' | 'needs_revision';

export interface Chapter {
  id: string;
  subjectId: SubjectId;
  branch?: SstBranch;
  number: number;
  title: string;
  subtitle?: string;
  unitLabel?: string;
}

export interface SubjectInfo {
  id: SubjectId;
  name: string;
  englishName: string;
  optional?: boolean;
  accentFrom: string;
  accentTo: string;
  softBg: string;
  softDarkBg: string;
  textColor: string;
  description: string;
}

export interface ChapterProgress {
  status: ChapterStatus;
  confidence: number; // 0-100
  revisedCount: number;
  lastStudied?: string;
  personalNote?: string;
}

export type DocType = 'blueprint' | 'pyq' | 'syllabus' | 'model_paper';

export interface StructuredBlueprint {
  detectedYear?: string;
  detectedSubject?: string;
  totalMarks?: number;
  duration?: string;
  examDateFound?: string;
  chapterWeightage: Array<{
    chapterName: string;
    marks: number;
    questionCount?: number;
    notes?: string;
  }>;
  questionFormatBreakdown: Array<{
    category: string;
    count: number;
    marksEach?: number;
    totalMarks?: number;
  }>;
  missingInfoWarnings: string[];
  summary: string;
}

export interface UploadedDocument {
  id: string;
  fileName: string;
  docType: DocType;
  subjectId: SubjectId | 'all';
  year?: string;
  sizeBytes: number;
  pageCount: number;
  method: 'text-layer' | 'ai-ocr' | 'manual-paste';
  text: string;
  uploadedAt: string;
  verifiedOfficial?: boolean;
  structured?: StructuredBlueprint;
}

export interface PyqAnalysisResult {
  subjectId: SubjectId | 'all';
  analyzedAt: string;
  paperCount: number;
  summary: string;
  disclaimer?: string;
  repeatedQuestions: Array<{
    question: string;
    yearsSeen: string[];
    chapter?: string;
    frequency: number;
  }>;
  frequentChapters: Array<{
    chapter: string;
    questionCount: number;
    totalMarksSeen?: number;
    keyTopics?: string[];
  }>;
  questionTypes: Array<{
    type: string;
    count: number;
    marks?: number;
  }>;
  yearWiseTrends?: Array<{
    year: string;
    totalQuestionsFound?: number;
    totalMarksFound?: number;
    observations: string;
  }>;
  importantTopics: string[];
}

export type QuestionCategory =
  | 'mcq'
  | 'very_short'
  | 'short'
  | 'long'
  | 'objective'
  | 'numerical'
  | 'map'
  | 'mixed';

export interface PracticeQuestion {
  id: string;
  type: string;
  question: string;
  options?: string[];
  correctIndex?: number;
  answer: string;
  explanation: string;
  suggestedMarks: number;
  topic: string;
  difficulty?: string;
  sourceLabel: 'DEMO' | 'AI अभ्यास' | 'आधिकारिक ब्लूप्रिंट आधारित AI';
}

export interface MockQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  chapter: string;
  marks: number;
}

export interface MockTestAttempt {
  id: string;
  title: string;
  subjectId: SubjectId;
  testType: 'chapter' | 'subject' | 'full';
  score: number;
  totalMarks: number;
  accuracy: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  timeTakenSec: number;
  takenAt: string;
  weakTopics: string[];
  isDemo?: boolean;
  hasVerifiedBlueprint?: boolean;
  questionResults: Array<{
    question: string;
    selectedIndex: number | null;
    correctIndex: number;
    topic: string;
    chapter: string;
    explanation: string;
    options: string[];
  }>;
}

export type StudyTaskPriority = 'high' | 'medium' | 'low';

export interface StudyTask {
  id: string;
  title: string;
  subjectId: SubjectId;
  chapterId?: string;
  date: string; // YYYY-MM-DD
  durationMin: number;
  completed: boolean;
  type: 'study' | 'revision' | 'mock' | 'pyq';
  priority: StudyTaskPriority;
}

export interface StudyLogEntry {
  date: string; // YYYY-MM-DD
  minutes: number;
  chaptersTouched: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: TeacherMode;
  subjectId?: SubjectId;
  chapterTitle?: string;
  createdAt: string;
}

export type TeacherMode =
  | 'explain'
  | 'step_by_step'
  | 'example'
  | 'solve'
  | 'math_calc'
  | 'revision_notes'
  | 'doubt';

export interface SavedNote {
  id: string;
  subjectId: SubjectId;
  chapterTitle: string;
  title: string;
  content: string;
  createdAt: string;
  sourceLabel: string;
}

export interface StudentProfile {
  name: string;
  targetPercent: number;
  dailyGoalMinutes: number;
  includeSanskrit: boolean;
  verifiedExamDate: string; // Empty string if not yet verified/entered
  examDateSourceNote: string;
}

export interface SstMapPoint {
  id: string;
  name: string;
  region: 'india' | 'rajasthan';
  category: 'इतिहास' | 'खनिज' | 'बंदरगाह / उद्योग' | 'नदी / बाँध' | 'राज्य / राजधानी';
  x: number; // percentage 0-100 on SVG viewBox
  y: number;
  hint: string;
  fact: string;
}

export interface AppState {
  theme: 'light' | 'dark';
  profile: StudentProfile;
  chapterProgress: Record<string, ChapterProgress>;
  documents: UploadedDocument[];
  pyqAnalyses: PyqAnalysisResult[];
  mockAttempts: MockTestAttempt[];
  studyTasks: StudyTask[];
  studyLogs: StudyLogEntry[];
  chatMessages: ChatMessage[];
  savedNotes: SavedNote[];
  savedQuestions: Record<string, PracticeQuestion[]>;
}

// =========================================================
// Official RBSE 2026-27 Blueprint Paper Generator Types
// =========================================================

export type PaperMedium = 'hi' | 'en';

export type OfficialDocKind = 'blueprint' | 'syllabus' | 'model_paper' | 'marking_scheme';

export type PaperMode =
  | 'full_board_model'
  | 'chapter_wise'
  | 'unit_wise'
  | 'important_practice'
  | 'mcq_paper'
  | 'case_based'
  | 'full_syllabus_practice';

export type OfficialQuestionType =
  | 'mcq'
  | 'fill_blank'
  | 'very_short'
  | 'short'
  | 'long'
  | 'case_based'
  | 'numerical'
  | 'map'
  | 'grammar'
  | 'writing';

export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'balanced';

export interface BlueprintSectionSpec {
  code: string; // e.g., "A", "B", "C", "D" or "खण्ड - अ"
  title: string;
  questionType: OfficialQuestionType;
  questionCount: number;
  marksPerQuestion: number;
  totalMarks: number;
  internalChoiceCount: number; // number of questions with OR / अथवा choice
  isCaseBased: boolean;
  instructions?: string;
}

export interface BlueprintChapterWeight {
  chapterName: string;
  marks: number;
  questionCount?: number;
}

export interface BlueprintCompetencyWeight {
  competency: string; // e.g. Knowledge / Understanding / Application / Analytical
  percent?: number;
  marks?: number;
}

export interface OfficialBlueprintRecord {
  id: string;
  session: string; // e.g. "2026-27"
  classLevel: '10';
  subjectId: SubjectId;
  subjectName: string;
  subjectCode: string;
  medium: PaperMedium;
  docType: OfficialDocKind;
  fileName: string;
  sourceTitle: string;
  sourceUrl: string; // default https://rajeduboard.rajasthan.gov.in/
  status: 'draft' | 'verified';
  totalTheoryMarks: number;
  internalAssessmentMarks: number;
  durationMinutes: number;
  durationLabel: string;
  sections: BlueprintSectionSpec[];
  chapterWeightage: BlueprintChapterWeight[];
  competencyWeightage: BlueprintCompetencyWeight[];
  difficultyDistribution: {
    easy?: number;
    medium?: number;
    hard?: number;
  };
  generalInstructions: string[];
  missingFields: string[];
  rawText: string;
  uploadedByUid: string;
  updatedAtStr: string;
  createdAtStr: string;
}

export interface GeneratedPaperQuestion {
  id: string;
  number: number;
  sectionCode: string;
  type: OfficialQuestionType;
  question: string;
  options?: string[];
  orAlternative?: string; // internal choice (अथवा / OR)
  orAlternativeOptions?: string[];
  casePassage?: string;
  marks: number;
  chapter: string;
  competency?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  diagramHint?: string;
}

export interface AnswerKeyEntry {
  questionId: string;
  questionNumber: number;
  correctOptionIndex?: number;
  correctAnswer: string;
  detailedSolution: string;
  markingPoints: string[];
  alternativeAcceptable?: string;
  marks: number;
  sourceType: 'ai_suggested' | 'official_reference';
}

export interface ValidationCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  required: boolean;
}

export interface PaperValidationResult {
  compliant: boolean;
  checks: ValidationCheckItem[];
  summary: string;
  computedTotalMarks: number;
  expectedTotalMarks: number | null;
  computedQuestionCount: number;
  expectedQuestionCount: number | null;
}

export interface GeneratedPaperRecord {
  id: string;
  ownerId: string;
  title: string;
  paperMode: PaperMode;
  session: string;
  classLevel: '10';
  subjectId: SubjectId;
  subjectName: string;
  subjectCode: string;
  medium: PaperMedium;
  difficultyLevel: DifficultyLevel;
  selectedChapters: string[];
  durationMinutes: number;
  durationLabel: string;
  totalMarks: number;
  generalInstructions: string[];
  sections: Array<{
    code: string;
    title: string;
    instructions?: string;
    totalMarks: number;
    questions: GeneratedPaperQuestion[];
  }>;
  answerKey: AnswerKeyEntry[];
  blueprintId: string | null;
  sourceDocumentName: string;
  sourceVerificationStatus: 'verified' | 'draft' | 'missing';
  sourceLastUpdated: string;
  validation: PaperValidationResult;
  disclaimer: string;
  createdAtStr: string;
}

export interface PaperAttemptAnswer {
  mcqIndex?: number;
  descriptiveText?: string;
}

export interface PaperAttemptRecord {
  id: string;
  ownerId: string;
  paperId: string;
  paperTitle: string;
  subjectId: SubjectId;
  medium: PaperMedium;
  status: 'in_progress' | 'submitted';
  answers: Record<string, PaperAttemptAnswer>;
  elapsedSec: number;
  remainingSec: number;
  mcqCorrect: number;
  mcqTotal: number;
  mcqScore: number;
  totalMarks: number;
  weakChapters: string[];
  chapterBreakdown: Array<{
    chapter: string;
    totalQuestions: number;
    mcqTotal: number;
    mcqCorrect: number;
  }>;
  startedAtStr: string;
  submittedAtStr?: string;
}

export const OFFICIAL_RBSE_PAPER_DISCLAIMER =
  'यह आधिकारिक RBSE Blueprint पर आधारित अभ्यास मॉडल पेपर है। वास्तविक वार्षिक परीक्षा का प्रश्न-पत्र इससे भिन्न हो सकता है।';

export const OFFICIAL_RBSE_PORTAL_URL = 'https://rajeduboard.rajasthan.gov.in/';

// =========================================================
// Centralized Admin PDF Management System Types
// =========================================================

export type CentralPdfCategory =
  | 'notes'
  | 'pyq'
  | 'model_paper'
  | 'official_blueprint'
  | 'important_questions'
  | 'practice_material';

export type CentralPdfVisibility = 'published' | 'unpublished';

export type CentralPdfMedium = 'hi' | 'en' | 'both';

export interface CentralPdfRecord {
  id: string;
  title: string;
  description?: string;
  category: CentralPdfCategory;
  subjectId: SubjectId | 'all';
  subjectName: string;
  classLevel: '10';
  chapter: string;
  medium: CentralPdfMedium;
  session?: string;
  fileName: string;
  fileSizeBytes: number;
  storagePath: string;
  downloadUrl: string;
  visibility: CentralPdfVisibility;
  uploadedByUid: string;
  uploadedAtStr: string;
  updatedAtStr: string;
}

export const CENTRAL_PDF_CATEGORIES: Array<{
  id: CentralPdfCategory;
  labelHi: string;
  labelEn: string;
}> = [
  { id: 'notes', labelHi: 'नोट्स', labelEn: 'Notes' },
  { id: 'pyq', labelHi: 'पिछले वर्षों के पेपर', labelEn: 'Previous Year Papers' },
  { id: 'model_paper', labelHi: 'मॉडल पेपर', labelEn: 'Model Papers' },
  { id: 'official_blueprint', labelHi: 'आधिकारिक Blueprint', labelEn: 'Official Blueprint' },
  { id: 'important_questions', labelHi: 'महत्वपूर्ण प्रश्न', labelEn: 'Important Questions' },
  { id: 'practice_material', labelHi: 'अभ्यास सामग्री', labelEn: 'Practice Material' },
];

