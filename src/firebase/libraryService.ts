import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './config';
import type { CentralPdfRecord } from '../types';

export const MAX_CENTRAL_PDF_BYTES = 25 * 1024 * 1024; // 25 MB

const safeStr = (val: string | undefined | null, max: number): string =>
  (val || '').trim().slice(0, max);

const safeId = (val: string): string =>
  val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'pdf';

export function sanitizePdfFileName(rawName: string): string {
  const base = rawName
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  return `${base || 'document'}.pdf`;
}

export function isSafeHttpsUrl(url: string | undefined | null): boolean {
  return typeof url === 'string' && url.startsWith('https://');
}

export function mapStorageErrorToHindi(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'storage/unauthorized') {
    return 'अनुमति अस्वीकृत (storage/unauthorized): कृपया सुनिश्चित करें कि आप सत्यापित Admin Google खाते से लॉगिन हैं और Firebase Console → Storage → Rules में storage.rules लागू हैं।';
  }
  if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found') {
    return 'Firebase Storage बकेट अभी सक्रिय नहीं मिला। कृपया Firebase Console → Storage → "Get started" पर क्लिक करके Storage सक्षम करें।';
  }
  if (code === 'storage/canceled') {
    return 'PDF अपलोड रद्द कर दिया गया।';
  }
  if (code === 'storage/quota-exceeded') {
    return 'Firebase Storage कोटा सीमा समाप्त हो गई है। कृपया Firebase Console में उपयोग की जांच करें।';
  }
  if (code === 'storage/retry-limit-exceeded') {
    return 'नेटवर्क समस्या के कारण अपलोड समय समाप्त हो गया। कृपया पुनः प्रयास करें।';
  }
  if (code === 'storage/object-not-found') {
    return 'यह PDF फ़ाइल Storage में उपलब्ध नहीं है। कृपया Admin से नई फ़ाइल अपलोड करने के लिए कहें।';
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.toLowerCase().includes('cors') || msg.toLowerCase().includes('network')) {
    return 'नेटवर्क या CORS त्रुटि। कृपया इंटरनेट जांचें या सुनिश्चित करें कि Firebase Storage सक्षम है।';
  }
  return `PDF फ़ाइल प्रोसेस करने में त्रुटि आई: ${msg}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function mapDocToRecord(id: string, v: Record<string, unknown>): CentralPdfRecord {
  return {
    id,
    title: String(v.title || ''),
    description: typeof v.description === 'string' ? v.description : '',
    category: (v.category as CentralPdfRecord['category']) || 'notes',
    subjectId: (v.subjectId as CentralPdfRecord['subjectId']) || 'all',
    subjectName: String(v.subjectName || ''),
    classLevel: '10',
    chapter: String(v.chapter || ''),
    medium: v.medium === 'en' || v.medium === 'both' ? v.medium : 'hi',
    session: typeof v.session === 'string' ? v.session : '2026-27',
    fileName: String(v.fileName || ''),
    fileSizeBytes: Number(v.fileSizeBytes || 0),
    storagePath: String(v.storagePath || ''),
    downloadUrl: String(v.downloadUrl || ''),
    visibility: v.visibility === 'published' ? 'published' : 'unpublished',
    uploadedByUid: String(v.uploadedByUid || ''),
    uploadedAtStr: String(v.uploadedAtStr || ''),
    updatedAtStr: String(v.updatedAtStr || ''),
  };
}

export function subscribeCentralPdfs(
  isAdmin: boolean,
  onData: (items: CentralPdfRecord[]) => void,
  onError: (errMsg: string) => void
): Unsubscribe {
  const path = 'centralPdfs';
  const q = isAdmin
    ? query(collection(db, path), limit(120))
    : query(collection(db, path), where('visibility', '==', 'published'), limit(120));

  return onSnapshot(
    q,
    (snap) => {
      const list: CentralPdfRecord[] = [];
      snap.forEach((d) => {
        list.push(mapDocToRecord(d.id, d.data()));
      });
      list.sort((a, b) => b.updatedAtStr.localeCompare(a.updatedAtStr));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        onError('PDF सूची लोड करने में समस्या आई। कृपया पुनः प्रयास करें।');
      }
    }
  );
}

export function validatePdfFile(file: File): string | null {
  const isPdfMime = file.type === 'application/pdf';
  const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfMime && !isPdfExt) {
    return 'कृपया केवल PDF फ़ाइल (.pdf) चुनें।';
  }
  if (file.size <= 0) {
    return 'चुनी गई PDF फ़ाइल खाली है।';
  }
  if (file.size > MAX_CENTRAL_PDF_BYTES) {
    return `PDF फ़ाइल का आकार अधिकतम 25 MB होना चाहिए (वर्तमान: ${formatFileSize(file.size)})।`;
  }
  return null;
}

export async function uploadCentralPdfFile(
  pdfId: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<{
  fileName: string;
  fileSizeBytes: number;
  storagePath: string;
  downloadUrl: string;
}> {
  const validationErr = validatePdfFile(file);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const cleanId = safeId(pdfId);
  const safeName = `${Date.now()}_${sanitizePdfFileName(file.name)}`;
  const storagePath = `central_pdfs/${cleanId}/${safeName}`;
  const storageRef = ref(storage, storagePath);

  try {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: 'application/pdf',
      customMetadata: {
        originalName: safeStr(file.name, 160),
      },
    });

    await new Promise<void>((resolve, reject) => {
      task.on(
        'state_changed',
        (snapshot) => {
          const pct = snapshot.totalBytes
            ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
            : 0;
          onProgress?.(pct);
        },
        (error) => reject(error),
        () => resolve()
      );
    });

    const downloadUrl = await getDownloadURL(task.snapshot.ref);
    if (!isSafeHttpsUrl(downloadUrl)) {
      throw new Error('अमान्य डाउनलोड URL प्राप्त हुआ।');
    }

    return {
      fileName: safeStr(file.name, 200),
      fileSizeBytes: Math.round(file.size),
      storagePath,
      downloadUrl,
    };
  } catch (err) {
    throw new Error(mapStorageErrorToHindi(err));
  }
}

export async function deleteCentralPdfFile(storagePath: string): Promise<void> {
  if (!storagePath || !storagePath.startsWith('central_pdfs/')) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'storage/object-not-found') return;
    console.warn('Could not delete old Storage file:', err);
  }
}

export async function createCentralPdfRecord(record: CentralPdfRecord): Promise<void> {
  const id = safeId(record.id);
  const path = `centralPdfs/${id}`;
  if (!isSafeHttpsUrl(record.downloadUrl)) {
    throw new Error('अमान्य डाउनलोड URL। केवल सुरक्षित https:// लिंक स्वीकार्य हैं।');
  }

  const nowStr = new Date().toISOString();
  const payload: Record<string, unknown> = {
    title: safeStr(record.title, 200),
    category: record.category,
    subjectId: record.subjectId,
    subjectName: safeStr(record.subjectName, 80),
    classLevel: '10',
    chapter: safeStr(record.chapter, 200),
    medium: record.medium,
    fileName: safeStr(record.fileName, 200),
    fileSizeBytes: Math.max(1, Math.min(MAX_CENTRAL_PDF_BYTES, Math.round(record.fileSizeBytes))),
    storagePath: safeStr(record.storagePath, 400),
    downloadUrl: safeStr(record.downloadUrl, 2000),
    visibility: record.visibility === 'published' ? 'published' : 'unpublished',
    uploadedByUid: record.uploadedByUid,
    uploadedAtStr: record.uploadedAtStr || nowStr,
    updatedAtStr: nowStr,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (record.description?.trim()) payload.description = safeStr(record.description, 1000);
  if (record.session?.trim()) payload.session = safeStr(record.session, 20);

  try {
    await setDoc(doc(db, 'centralPdfs', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCentralPdfRecord(
  id: string,
  patch: Partial<
    Pick<
      CentralPdfRecord,
      | 'title'
      | 'description'
      | 'category'
      | 'subjectId'
      | 'subjectName'
      | 'chapter'
      | 'medium'
      | 'session'
      | 'fileName'
      | 'fileSizeBytes'
      | 'storagePath'
      | 'downloadUrl'
      | 'visibility'
    >
  >
): Promise<void> {
  const cleanId = safeId(id);
  const path = `centralPdfs/${cleanId}`;
  const updateData: Record<string, unknown> = {
    updatedAtStr: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) updateData.title = safeStr(patch.title, 200);
  if (patch.description !== undefined) updateData.description = safeStr(patch.description, 1000);
  if (patch.category !== undefined) updateData.category = patch.category;
  if (patch.subjectId !== undefined) updateData.subjectId = patch.subjectId;
  if (patch.subjectName !== undefined) updateData.subjectName = safeStr(patch.subjectName, 80);
  if (patch.chapter !== undefined) updateData.chapter = safeStr(patch.chapter, 200);
  if (patch.medium !== undefined) updateData.medium = patch.medium;
  if (patch.session !== undefined) updateData.session = safeStr(patch.session, 20);
  if (patch.fileName !== undefined) updateData.fileName = safeStr(patch.fileName, 200);
  if (patch.fileSizeBytes !== undefined) {
    updateData.fileSizeBytes = Math.max(
      1,
      Math.min(MAX_CENTRAL_PDF_BYTES, Math.round(patch.fileSizeBytes))
    );
  }
  if (patch.storagePath !== undefined) updateData.storagePath = safeStr(patch.storagePath, 400);
  if (patch.downloadUrl !== undefined) {
    if (!isSafeHttpsUrl(patch.downloadUrl)) {
      throw new Error('अमान्य डाउनलोड URL।');
    }
    updateData.downloadUrl = safeStr(patch.downloadUrl, 2000);
  }
  if (patch.visibility !== undefined) updateData.visibility = patch.visibility;

  try {
    await updateDoc(doc(db, 'centralPdfs', cleanId), updateData);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCentralPdfRecord(record: CentralPdfRecord): Promise<void> {
  const cleanId = safeId(record.id);
  const path = `centralPdfs/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'centralPdfs', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  await deleteCentralPdfFile(record.storagePath);
}

export function triggerPdfDownload(record: CentralPdfRecord): void {
  if (!isSafeHttpsUrl(record.downloadUrl)) {
    throw new Error('डाउनलोड लिंक अमान्य या असुरक्षित है।');
  }
  const link = document.createElement('a');
  link.href = record.downloadUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.download = record.fileName || 'document.pdf';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
