import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import type {
  AppState,
  ChapterProgress,
  ChatMessage,
  MockTestAttempt,
  PyqAnalysisResult,
  SavedNote,
  StudentProfile,
  StudyLogEntry,
  StudyTask,
  UploadedDocument,
} from '../types';
import { createDefaultState } from '../utils/storage';

const safeStr = (val: string | undefined | null, max: number): string =>
  (val || '').slice(0, max);

const safeInt = (val: number | undefined, min: number, max: number, fallback = min): number => {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const safeId = (val: string): string => val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'item';

const isoDateOrToday = (val: string | undefined): string => {
  if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  return new Date().toISOString().slice(0, 10);
};

// Strip undefined keys so Firestore never rejects payloads with undefined values
function cleanUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export async function ensureUserAccountAndLoadState(user: User): Promise<AppState> {
  const uid = user.uid;
  const defaults = createDefaultState();
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/account`;

  const displayName = safeStr(user.displayName || user.email?.split('@')[0] || 'विद्यार्थी', 120);
  const photoURL = safeStr(user.photoURL, 1000);
  const email = safeStr(user.email, 200);

  let loadedProfile: StudentProfile = {
    ...defaults.profile,
    name: displayName,
  };
  let loadedTheme: 'light' | 'dark' = defaults.theme;

  // 1. Ensure parent user profile exists
  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        displayName,
        photoURL,
        targetPercent: defaults.profile.targetPercent,
        dailyGoalMinutes: defaults.profile.dailyGoalMinutes,
        includeSanskrit: defaults.profile.includeSanskrit,
        verifiedExamDate: '',
        examDateSourceNote: '',
        theme: defaults.theme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = userSnap.data();
      loadedProfile = {
        name: typeof data.displayName === 'string' ? data.displayName : displayName,
        targetPercent: safeInt(data.targetPercent, 50, 100, 90),
        dailyGoalMinutes: safeInt(data.dailyGoalMinutes, 30, 720, 180),
        includeSanskrit: Boolean(data.includeSanskrit),
        verifiedExamDate: typeof data.verifiedExamDate === 'string' ? data.verifiedExamDate : '',
        examDateSourceNote: typeof data.examDateSourceNote === 'string' ? data.examDateSourceNote : '',
      };
      loadedTheme = data.theme === 'dark' ? 'dark' : 'light';

      // Refresh Google photoURL only if changed
      if (photoURL && data.photoURL !== photoURL) {
        await updateDoc(userRef, {
          photoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  // 2. Ensure isolated PII doc exists
  if (email) {
    try {
      const privRef = doc(db, 'users', uid, 'private', 'account');
      const privSnap = await getDoc(privRef);
      if (!privSnap.exists()) {
        await setDoc(privRef, {
          ownerId: uid,
          email,
          provider: 'google.com',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, privatePath);
    }
  }

  // 3. Load student's private subcollections (strictly scoped + bounded limits)
  const chapterProgress: Record<string, ChapterProgress> = {};
  const mockAttempts: MockTestAttempt[] = [];
  const studyTasks: StudyTask[] = [];
  const studyLogs: StudyLogEntry[] = [];
  const savedNotes: SavedNote[] = [];
  const documents: UploadedDocument[] = [];
  const chatMessages: ChatMessage[] = [];
  const pyqAnalyses: PyqAnalysisResult[] = [];

  const loadList = async (sub: string, maxDocs: number) => {
    const colPath = `users/${uid}/${sub}`;
    try {
      const q = query(
        collection(db, 'users', uid, sub),
        where('ownerId', '==', uid),
        limit(maxDocs)
      );
      return await getDocs(q);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
  };

  const [cpSnap, maSnap, stSnap, slSnap, ntSnap, dcSnap, cmSnap, pqSnap] = await Promise.all([
    loadList('chapterProgress', 100),
    loadList('mockAttempts', 40),
    loadList('studyTasks', 80),
    loadList('studyLogs', 90),
    loadList('notes', 50),
    loadList('documents', 25),
    loadList('chatMessages', 40),
    loadList('pyqAnalyses', 10),
  ]);

  cpSnap.forEach((d) => {
    const v = d.data();
    chapterProgress[d.id] = {
      status: v.status || 'not_started',
      confidence: safeInt(v.confidence, 0, 100, 0),
      revisedCount: safeInt(v.revisedCount, 0, 9999, 0),
      lastStudied: typeof v.lastStudied === 'string' ? v.lastStudied : undefined,
      personalNote: typeof v.personalNote === 'string' ? v.personalNote : undefined,
    };
  });

  maSnap.forEach((d) => {
    const v = d.data();
    mockAttempts.push({
      id: d.id,
      title: v.title || 'मॉक टेस्ट',
      subjectId: v.subjectId || 'science',
      testType: v.testType || 'chapter',
      score: Number(v.score || 0),
      totalMarks: Number(v.totalMarks || 1),
      accuracy: Number(v.accuracy || 0),
      correctCount: safeInt(v.correctCount, 0, 500, 0),
      wrongCount: safeInt(v.wrongCount, 0, 500, 0),
      skippedCount: safeInt(v.skippedCount, 0, 500, 0),
      timeTakenSec: safeInt(v.timeTakenSec, 0, 36000, 0),
      takenAt: v.takenAt || new Date().toISOString(),
      weakTopics: Array.isArray(v.weakTopics) ? v.weakTopics : [],
      isDemo: Boolean(v.isDemo),
      hasVerifiedBlueprint: Boolean(v.hasVerifiedBlueprint),
      questionResults: Array.isArray(v.questionResults) ? v.questionResults : [],
    });
  });
  mockAttempts.sort((a, b) => b.takenAt.localeCompare(a.takenAt));

  stSnap.forEach((d) => {
    const v = d.data();
    studyTasks.push({
      id: d.id,
      title: v.title || '',
      subjectId: v.subjectId || 'science',
      chapterId: typeof v.chapterId === 'string' ? v.chapterId : undefined,
      date: v.date || isoDateOrToday(undefined),
      durationMin: safeInt(v.durationMin, 5, 480, 30),
      completed: Boolean(v.completed),
      type: v.type || 'study',
      priority: v.priority || 'medium',
    });
  });
  studyTasks.sort((a, b) => a.date.localeCompare(b.date));

  slSnap.forEach((d) => {
    const v = d.data();
    studyLogs.push({
      date: v.date || d.id,
      minutes: safeInt(v.minutes, 0, 1440, 0),
      chaptersTouched: safeInt(v.chaptersTouched, 0, 200, 0),
    });
  });

  ntSnap.forEach((d) => {
    const v = d.data();
    savedNotes.push({
      id: d.id,
      subjectId: v.subjectId || 'science',
      chapterTitle: v.chapterTitle || '',
      title: v.title || '',
      content: v.content || '',
      sourceLabel: v.sourceLabel || 'AI नोट्स',
      createdAt: v.createdAtStr || new Date().toISOString(),
    });
  });
  savedNotes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  dcSnap.forEach((d) => {
    const v = d.data();
    documents.push({
      id: d.id,
      fileName: v.fileName || 'document.pdf',
      docType: v.docType || 'blueprint',
      subjectId: v.subjectId || 'all',
      year: typeof v.year === 'string' ? v.year : undefined,
      sizeBytes: safeInt(v.sizeBytes, 0, 20000000, 0),
      pageCount: safeInt(v.pageCount, 0, 500, 0),
      method: v.method || 'text-layer',
      text: v.text || '',
      uploadedAt: v.uploadedAt || new Date().toISOString(),
      verifiedOfficial: Boolean(v.verifiedOfficial),
      structured: v.structured && typeof v.structured === 'object' ? v.structured : undefined,
    });
  });
  documents.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));

  cmSnap.forEach((d) => {
    const v = d.data();
    chatMessages.push({
      id: d.id,
      role: v.role === 'user' ? 'user' : 'assistant',
      text: v.text || '',
      mode: v.mode,
      subjectId: v.subjectId,
      chapterTitle: v.chapterTitle,
      createdAt: v.createdAtStr || new Date().toISOString(),
    });
  });
  chatMessages.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  pqSnap.forEach((d) => {
    const v = d.data();
    pyqAnalyses.push({
      subjectId: v.subjectId || 'all',
      analyzedAt: v.analyzedAt || new Date().toISOString(),
      paperCount: safeInt(v.paperCount, 1, 20, 1),
      summary: v.summary || '',
      disclaimer: v.disclaimer,
      repeatedQuestions: Array.isArray(v.repeatedQuestions) ? v.repeatedQuestions : [],
      frequentChapters: Array.isArray(v.frequentChapters) ? v.frequentChapters : [],
      questionTypes: Array.isArray(v.questionTypes) ? v.questionTypes : [],
      yearWiseTrends: Array.isArray(v.yearWiseTrends) ? v.yearWiseTrends : undefined,
      importantTopics: Array.isArray(v.importantTopics) ? v.importantTopics : [],
    });
  });

  return {
    theme: loadedTheme,
    profile: loadedProfile,
    chapterProgress,
    documents,
    pyqAnalyses,
    mockAttempts,
    studyTasks,
    studyLogs,
    chatMessages: chatMessages.length > 0 ? chatMessages : defaults.chatMessages,
    savedNotes,
    savedQuestions: {},
  };
}

export async function saveUserProfileCloud(
  uid: string,
  profile: StudentProfile,
  theme: 'light' | 'dark'
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: safeStr(profile.name || 'विद्यार्थी', 120),
      targetPercent: safeInt(profile.targetPercent, 50, 100, 90),
      dailyGoalMinutes: safeInt(profile.dailyGoalMinutes, 30, 720, 180),
      includeSanskrit: Boolean(profile.includeSanskrit),
      verifiedExamDate: safeStr(profile.verifiedExamDate, 20),
      examDateSourceNote: safeStr(profile.examDateSourceNote, 300),
      theme,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveChapterProgressCloud(
  uid: string,
  chapterId: string,
  progress: ChapterProgress
): Promise<void> {
  const id = safeId(chapterId).slice(0, 40);
  const path = `users/${uid}/chapterProgress/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'chapterProgress', id);
    const snap = await getDoc(ref);
    const payload = cleanUndefined({
      status: progress.status,
      confidence: safeInt(progress.confidence, 0, 100, 0),
      revisedCount: safeInt(progress.revisedCount, 0, 9999, 0),
      lastStudied: safeStr(progress.lastStudied, 20),
      personalNote: safeStr(progress.personalNote, 2000),
      updatedAt: serverTimestamp(),
    });
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        chapterId: id,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveMockAttemptCloud(uid: string, attempt: MockTestAttempt): Promise<void> {
  const id = safeId(attempt.id);
  const path = `users/${uid}/mockAttempts/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'mockAttempts', id), {
      ownerId: uid,
      title: safeStr(attempt.title || 'मॉक टेस्ट', 200),
      subjectId: attempt.subjectId,
      testType: attempt.testType,
      score: Math.max(0, Math.min(500, Number(attempt.score) || 0)),
      totalMarks: Math.max(1, Math.min(500, Number(attempt.totalMarks) || 1)),
      accuracy: Math.max(0, Math.min(100, Number(attempt.accuracy) || 0)),
      correctCount: safeInt(attempt.correctCount, 0, 500, 0),
      wrongCount: safeInt(attempt.wrongCount, 0, 500, 0),
      skippedCount: safeInt(attempt.skippedCount, 0, 500, 0),
      timeTakenSec: safeInt(attempt.timeTakenSec, 0, 36000, 0),
      takenAt: safeStr(attempt.takenAt, 40),
      weakTopics: attempt.weakTopics.slice(0, 12).map((t) => safeStr(t, 120)),
      isDemo: Boolean(attempt.isDemo),
      hasVerifiedBlueprint: Boolean(attempt.hasVerifiedBlueprint),
      questionResults: attempt.questionResults.slice(0, 30),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveStudyTaskCloud(uid: string, task: StudyTask): Promise<void> {
  const id = safeId(task.id);
  const path = `users/${uid}/studyTasks/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'studyTasks', id);
    const snap = await getDoc(ref);
    const fields = cleanUndefined({
      title: safeStr(task.title, 250),
      subjectId: task.subjectId,
      chapterId: task.chapterId ? safeStr(task.chapterId, 40) : undefined,
      date: isoDateOrToday(task.date),
      durationMin: safeInt(task.durationMin, 5, 480, 30),
      completed: Boolean(task.completed),
      type: task.type,
      priority: task.priority,
      updatedAt: serverTimestamp(),
    });
    if (snap.exists()) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        ...fields,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteStudyTaskCloud(uid: string, taskId: string): Promise<void> {
  const id = safeId(taskId);
  const path = `users/${uid}/studyTasks/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyTasks', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveStudyLogCloud(uid: string, log: StudyLogEntry): Promise<void> {
  const id = isoDateOrToday(log.date);
  const path = `users/${uid}/studyLogs/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'studyLogs', id);
    const snap = await getDoc(ref);
    const payload = {
      minutes: safeInt(log.minutes, 0, 1440, 0),
      chaptersTouched: safeInt(log.chaptersTouched, 0, 200, 1),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        date: id,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveNoteCloud(uid: string, note: SavedNote): Promise<void> {
  const id = safeId(note.id);
  const path = `users/${uid}/notes/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notes', id), {
      ownerId: uid,
      subjectId: note.subjectId,
      chapterTitle: safeStr(note.chapterTitle || 'सामान्य', 200),
      title: safeStr(note.title || 'नोट्स', 250),
      content: safeStr(note.content || ' ', 50000),
      sourceLabel: safeStr(note.sourceLabel || 'AI नोट्स', 100),
      createdAtStr: safeStr(note.createdAt, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveDocumentCloud(uid: string, docItem: UploadedDocument): Promise<void> {
  const id = safeId(docItem.id);
  const path = `users/${uid}/documents/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'documents', id),
      cleanUndefined({
        ownerId: uid,
        fileName: safeStr(docItem.fileName, 200),
        docType: docItem.docType,
        subjectId: docItem.subjectId,
        year: docItem.year ? safeStr(docItem.year, 12) : undefined,
        sizeBytes: safeInt(docItem.sizeBytes, 0, 20000000, 0),
        pageCount: safeInt(docItem.pageCount, 0, 500, 0),
        method: docItem.method,
        text: safeStr(docItem.text || ' ', 44000),
        uploadedAt: safeStr(docItem.uploadedAt, 40),
        verifiedOfficial: Boolean(docItem.verifiedOfficial),
        structured: docItem.structured,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateDocumentCloud(
  uid: string,
  docId: string,
  patch: Partial<UploadedDocument>
): Promise<void> {
  const id = safeId(docId);
  const path = `users/${uid}/documents/${id}`;
  try {
    const allowed: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.fileName !== undefined) allowed.fileName = safeStr(patch.fileName, 200);
    if (patch.docType !== undefined) allowed.docType = patch.docType;
    if (patch.subjectId !== undefined) allowed.subjectId = patch.subjectId;
    if (patch.year !== undefined) allowed.year = safeStr(patch.year, 12);
    if (patch.verifiedOfficial !== undefined) allowed.verifiedOfficial = Boolean(patch.verifiedOfficial);
    if (patch.structured !== undefined) allowed.structured = patch.structured;
    await updateDoc(doc(db, 'users', uid, 'documents', id), allowed);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDocumentCloud(uid: string, docId: string): Promise<void> {
  const id = safeId(docId);
  const path = `users/${uid}/documents/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'documents', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveChatMessageCloud(uid: string, msg: ChatMessage): Promise<void> {
  const id = safeId(msg.id);
  const path = `users/${uid}/chatMessages/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'chatMessages', id),
      cleanUndefined({
        ownerId: uid,
        role: msg.role,
        text: safeStr(msg.text || ' ', 16000),
        mode: msg.mode ? safeStr(msg.mode, 40) : undefined,
        subjectId: msg.subjectId ? safeStr(msg.subjectId, 30) : undefined,
        chapterTitle: msg.chapterTitle ? safeStr(msg.chapterTitle, 200) : undefined,
        createdAtStr: safeStr(msg.createdAt, 40),
        createdAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function clearChatMessagesCloud(uid: string, msgIds: string[]): Promise<void> {
  if (msgIds.length === 0) return;
  const path = `users/${uid}/chatMessages`;
  try {
    const batch = writeBatch(db);
    msgIds.slice(0, 40).forEach((rawId) => {
      if (rawId === 'welcome-msg') return;
      batch.delete(doc(db, 'users', uid, 'chatMessages', safeId(rawId)));
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function savePyqAnalysisCloud(
  uid: string,
  analysis: PyqAnalysisResult
): Promise<void> {
  const id = safeId(analysis.subjectId);
  const path = `users/${uid}/pyqAnalyses/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'pyqAnalyses', id);
    const snap = await getDoc(ref);
    const payload = cleanUndefined({
      analyzedAt: safeStr(analysis.analyzedAt, 40),
      paperCount: safeInt(analysis.paperCount, 1, 20, 1),
      summary: safeStr(analysis.summary || ' ', 4000),
      disclaimer: analysis.disclaimer ? safeStr(analysis.disclaimer, 1000) : undefined,
      repeatedQuestions: analysis.repeatedQuestions.slice(0, 40),
      frequentChapters: analysis.frequentChapters.slice(0, 40),
      questionTypes: analysis.questionTypes.slice(0, 20),
      yearWiseTrends: analysis.yearWiseTrends ? analysis.yearWiseTrends.slice(0, 20) : undefined,
      importantTopics: analysis.importantTopics.slice(0, 40).map((t) => safeStr(t, 200)),
      updatedAt: serverTimestamp(),
    });
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        subjectId: analysis.subjectId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function resetStudentCloudData(uid: string, currentState: AppState): Promise<void> {
  const collections: Array<[string, string[]]> = [
    ['chapterProgress', Object.keys(currentState.chapterProgress)],
    ['mockAttempts', currentState.mockAttempts.map((m) => m.id)],
    ['studyTasks', currentState.studyTasks.map((t) => t.id)],
    ['studyLogs', currentState.studyLogs.map((l) => l.date)],
    ['notes', currentState.savedNotes.map((n) => n.id)],
    ['documents', currentState.documents.map((d) => d.id)],
    ['chatMessages', currentState.chatMessages.filter((m) => m.id !== 'welcome-msg').map((m) => m.id)],
    ['pyqAnalyses', currentState.pyqAnalyses.map((p) => p.subjectId)],
  ];

  for (const [sub, ids] of collections) {
    if (ids.length === 0) continue;
    const path = `users/${uid}/${sub}`;
    try {
      const batch = writeBatch(db);
      ids.slice(0, 400).forEach((rawId) => {
        batch.delete(doc(db, 'users', uid, sub, safeId(rawId)));
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }
}
