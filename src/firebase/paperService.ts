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
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import type {
  GeneratedPaperRecord,
  OfficialBlueprintRecord,
  PaperAttemptRecord,
} from '../types';

const ADMIN_BOOTSTRAP_EMAIL = 'luffy341304@gmail.com';

const safeStr = (val: string | undefined | null, max: number): string =>
  (val || '').slice(0, max);

const safeId = (val: string): string =>
  val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'item';

function cleanUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email === ADMIN_BOOTSTRAP_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists() && snap.data()?.role === 'admin';
  } catch {
    return false;
  }
}

export async function listOfficialBlueprints(isAdmin: boolean): Promise<OfficialBlueprintRecord[]> {
  const path = 'officialBlueprints';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('status', '==', 'verified'), limit(100));
    const snap = await getDocs(q);
    const items: OfficialBlueprintRecord[] = [];
    snap.forEach((d) => {
      const v = d.data();
      items.push({
        id: d.id,
        session: v.session || '2026-27',
        classLevel: '10',
        subjectId: v.subjectId || 'science',
        subjectName: v.subjectName || '',
        subjectCode: v.subjectCode || '',
        medium: v.medium === 'en' ? 'en' : 'hi',
        docType: v.docType || 'blueprint',
        fileName: v.fileName || '',
        sourceTitle: v.sourceTitle || '',
        sourceUrl: v.sourceUrl || 'https://rajeduboard.rajasthan.gov.in/',
        status: v.status === 'verified' ? 'verified' : 'draft',
        totalTheoryMarks: Number(v.totalTheoryMarks || 0),
        internalAssessmentMarks: Number(v.internalAssessmentMarks || 0),
        durationMinutes: Number(v.durationMinutes || 0),
        durationLabel: v.durationLabel || '',
        sections: Array.isArray(v.sections) ? v.sections : [],
        chapterWeightage: Array.isArray(v.chapterWeightage) ? v.chapterWeightage : [],
        competencyWeightage: Array.isArray(v.competencyWeightage) ? v.competencyWeightage : [],
        difficultyDistribution:
          v.difficultyDistribution && typeof v.difficultyDistribution === 'object'
            ? v.difficultyDistribution
            : {},
        generalInstructions: Array.isArray(v.generalInstructions) ? v.generalInstructions : [],
        missingFields: Array.isArray(v.missingFields) ? v.missingFields : [],
        rawText: typeof v.rawText === 'string' ? v.rawText : '',
        uploadedByUid: v.uploadedByUid || '',
        createdAtStr: v.createdAtStr || '',
        updatedAtStr: v.updatedAtStr || '',
      });
    });
    items.sort((a, b) => b.updatedAtStr.localeCompare(a.updatedAtStr));
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveOfficialBlueprintCloud(
  bp: OfficialBlueprintRecord,
  isUpdate: boolean
): Promise<void> {
  const id = safeId(bp.id);
  const path = `officialBlueprints/${id}`;
  const nowStr = new Date().toISOString();
  const baseFields = cleanUndefined({
    session: safeStr(bp.session || '2026-27', 20),
    subjectName: safeStr(bp.subjectName, 80),
    subjectCode: safeStr(bp.subjectCode, 20),
    medium: bp.medium === 'en' ? 'en' : 'hi',
    docType: bp.docType,
    fileName: safeStr(bp.fileName, 200),
    sourceTitle: safeStr(bp.sourceTitle, 200),
    sourceUrl: safeStr(bp.sourceUrl || 'https://rajeduboard.rajasthan.gov.in/', 400),
    status: bp.status === 'verified' ? 'verified' : 'draft',
    totalTheoryMarks: Math.max(0, Math.min(200, Number(bp.totalTheoryMarks) || 0)),
    internalAssessmentMarks: Math.max(0, Math.min(100, Number(bp.internalAssessmentMarks) || 0)),
    durationMinutes: Math.max(0, Math.min(360, Math.round(Number(bp.durationMinutes) || 0))),
    durationLabel: safeStr(bp.durationLabel, 60),
    sections: bp.sections.slice(0, 15),
    chapterWeightage: bp.chapterWeightage.slice(0, 40),
    competencyWeightage: bp.competencyWeightage.slice(0, 15),
    difficultyDistribution: bp.difficultyDistribution || {},
    generalInstructions: bp.generalInstructions.slice(0, 30).map((s) => safeStr(s, 300)),
    missingFields: bp.missingFields.slice(0, 30).map((s) => safeStr(s, 120)),
    rawText: safeStr(bp.rawText, 38000),
    updatedAtStr: nowStr,
    updatedAt: serverTimestamp(),
  });

  try {
    const ref = doc(db, 'officialBlueprints', id);
    if (isUpdate) {
      await updateDoc(ref, baseFields);
    } else {
      await setDoc(ref, {
        ...baseFields,
        classLevel: '10',
        subjectId: bp.subjectId,
        uploadedByUid: bp.uploadedByUid,
        createdAtStr: bp.createdAtStr || nowStr,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteOfficialBlueprintCloud(id: string): Promise<void> {
  const cleanId = safeId(id);
  const path = `officialBlueprints/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'officialBlueprints', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listGeneratedPapersCloud(uid: string): Promise<GeneratedPaperRecord[]> {
  const path = `users/${uid}/generatedPapers`;
  try {
    const q = query(
      collection(db, 'users', uid, 'generatedPapers'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    const list: GeneratedPaperRecord[] = [];
    snap.forEach((d) => {
      const v = d.data();
      list.push({
        ...(v as Omit<GeneratedPaperRecord, 'id'>),
        id: d.id,
      });
    });
    list.sort((a, b) => (b.createdAtStr || '').localeCompare(a.createdAtStr || ''));
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveGeneratedPaperCloud(
  uid: string,
  paper: GeneratedPaperRecord
): Promise<void> {
  const id = safeId(paper.id);
  const path = `users/${uid}/generatedPapers/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'generatedPapers', id),
      cleanUndefined({
        ownerId: uid,
        title: safeStr(paper.title, 220),
        paperMode: paper.paperMode,
        session: safeStr(paper.session, 20),
        classLevel: '10',
        subjectId: paper.subjectId,
        subjectName: safeStr(paper.subjectName, 80),
        subjectCode: safeStr(paper.subjectCode, 20),
        medium: paper.medium,
        difficultyLevel: paper.difficultyLevel,
        selectedChapters: paper.selectedChapters.slice(0, 40).map((c) => safeStr(c, 160)),
        durationMinutes: Math.max(1, Math.min(360, Math.round(paper.durationMinutes))),
        durationLabel: safeStr(paper.durationLabel, 60),
        totalMarks: Math.max(1, Math.min(300, Number(paper.totalMarks) || 1)),
        generalInstructions: paper.generalInstructions.slice(0, 30).map((s) => safeStr(s, 300)),
        sections: paper.sections.slice(0, 15),
        answerKey: paper.answerKey.slice(0, 100),
        blueprintId: paper.blueprintId ? safeId(paper.blueprintId) : null,
        sourceDocumentName: safeStr(paper.sourceDocumentName, 200),
        sourceVerificationStatus: paper.sourceVerificationStatus,
        sourceLastUpdated: safeStr(paper.sourceLastUpdated, 40),
        validation: paper.validation,
        disclaimer: safeStr(paper.disclaimer, 500),
        createdAtStr: safeStr(paper.createdAtStr || new Date().toISOString(), 40),
        createdAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteGeneratedPaperCloud(uid: string, paperId: string): Promise<void> {
  const id = safeId(paperId);
  const path = `users/${uid}/generatedPapers/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'generatedPapers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listPaperAttemptsCloud(uid: string): Promise<PaperAttemptRecord[]> {
  const path = `users/${uid}/paperAttempts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'paperAttempts'),
      where('ownerId', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    const list: PaperAttemptRecord[] = [];
    snap.forEach((d) => {
      const v = d.data();
      list.push({
        ...(v as Omit<PaperAttemptRecord, 'id'>),
        id: d.id,
      });
    });
    list.sort((a, b) => (b.startedAtStr || '').localeCompare(a.startedAtStr || ''));
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function savePaperAttemptCloud(
  uid: string,
  attempt: PaperAttemptRecord,
  isUpdate: boolean
): Promise<void> {
  const id = safeId(attempt.id);
  const path = `users/${uid}/paperAttempts/${id}`;
  const mutableFields = cleanUndefined({
    status: attempt.status,
    answers: attempt.answers,
    elapsedSec: Math.max(0, Math.min(36000, Math.round(attempt.elapsedSec))),
    remainingSec: Math.max(0, Math.min(36000, Math.round(attempt.remainingSec))),
    mcqCorrect: Math.max(0, Math.min(120, Math.round(attempt.mcqCorrect))),
    mcqTotal: Math.max(0, Math.min(120, Math.round(attempt.mcqTotal))),
    mcqScore: Math.max(0, Math.min(300, Number(attempt.mcqScore) || 0)),
    totalMarks: Math.max(1, Math.min(300, Number(attempt.totalMarks) || 1)),
    weakChapters: attempt.weakChapters.slice(0, 30).map((c) => safeStr(c, 160)),
    chapterBreakdown: attempt.chapterBreakdown.slice(0, 40),
    submittedAtStr: attempt.submittedAtStr ? safeStr(attempt.submittedAtStr, 40) : undefined,
    updatedAt: serverTimestamp(),
  });

  try {
    const ref = doc(db, 'users', uid, 'paperAttempts', id);
    if (isUpdate) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        ...mutableFields,
        ownerId: uid,
        paperId: safeId(attempt.paperId),
        paperTitle: safeStr(attempt.paperTitle, 220),
        subjectId: attempt.subjectId,
        medium: attempt.medium,
        startedAtStr: safeStr(attempt.startedAtStr || new Date().toISOString(), 40),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}
