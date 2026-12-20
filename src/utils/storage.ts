import type { AppState } from '../types';
import { createInitialDemoTasks } from '../data/syllabus';

const STORAGE_KEY = 'rbse_90plus_state_v1';

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createDefaultState(): AppState {
  return {
    theme: 'light',
    profile: {
      name: 'विद्यार्थी',
      targetPercent: 90,
      dailyGoalMinutes: 180,
      includeSanskrit: false,
      verifiedExamDate: '',
      examDateSourceNote: '',
    },
    chapterProgress: {},
    documents: [],
    pyqAnalyses: [],
    mockAttempts: [],
    studyTasks: createInitialDemoTasks(),
    studyLogs: [],
    chatMessages: [
      {
        id: 'welcome-msg',
        role: 'assistant',
        text: 'नमस्ते! मैं **AI गुरु जी** हूँ — आपका RBSE कक्षा 10 (2027) हिंदी माध्यम अध्ययन साथी।\n\nआप मुझसे किसी भी अध्याय की **सरल हिंदी व्याख्या**, **कठिन प्रश्न का चरणबद्ध हल**, **गणित/विज्ञान संख्यात्मक गणना**, या **रिवीज़न नोट्स** बनवा सकते हैं। नीचे कोई भी त्वरित विकल्प चुनें या सीधे अपना प्रश्न लिखें।',
        mode: 'doubt',
        createdAt: new Date().toISOString(),
      },
    ],
    savedNotes: [],
    savedQuestions: {},
  };
}

export function loadAppState(): AppState {
  const fallback = createDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      ...fallback,
      ...parsed,
      profile: {
        ...fallback.profile,
        ...(parsed.profile || {}),
      },
      chapterProgress: parsed.chapterProgress || {},
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      pyqAnalyses: Array.isArray(parsed.pyqAnalyses) ? parsed.pyqAnalyses : [],
      mockAttempts: Array.isArray(parsed.mockAttempts) ? parsed.mockAttempts : [],
      studyTasks: Array.isArray(parsed.studyTasks) ? parsed.studyTasks : fallback.studyTasks,
      studyLogs: Array.isArray(parsed.studyLogs) ? parsed.studyLogs : [],
      chatMessages:
        Array.isArray(parsed.chatMessages) && parsed.chatMessages.length > 0
          ? parsed.chatMessages
          : fallback.chatMessages,
      savedNotes: Array.isArray(parsed.savedNotes) ? parsed.savedNotes : [],
      savedQuestions: parsed.savedQuestions || {},
    };
  } catch {
    return fallback;
  }
}

export function saveAppState(state: AppState): boolean {
  try {
    // Keep uploaded doc text trimmed gracefully if localStorage quota gets tight
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    try {
      const compact: AppState = {
        ...state,
        documents: state.documents.map((d) => ({ ...d, text: d.text.slice(0, 12000) })),
        chatMessages: state.chatMessages.slice(-24),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearLegacyLocalState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors in private/sandboxed contexts
  }
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Opens a clean printable view in a new iframe for flawless Devanagari Hindi PDF export (no window.open / popup block!)
export function printHindiNoteAsPdf(title: string, subtitle: string, markdownContent: string) {
  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const lines = markdownContent.split('\n');
  const htmlBody = lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '<div style="height:8px"></div>';
      if (trimmed.startsWith('### ')) {
        return `<h3 style="font-size:15px;font-weight:700;color:#4f46e5;margin:14px 0 6px">${escapeHtml(trimmed.slice(4))}</h3>`;
      }
      if (trimmed.startsWith('## ')) {
        return `<h2 style="font-size:17px;font-weight:700;color:#1e3a8a;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin:18px 0 8px">${escapeHtml(trimmed.slice(3))}</h2>`;
      }
      if (trimmed.startsWith('# ')) {
        return `<h1 style="font-size:20px;font-weight:800;color:#0f172a;margin:16px 0 8px">${escapeHtml(trimmed.slice(2))}</h1>`;
      }
      const boldFormatted = escapeHtml(trimmed).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        return `<div style="display:flex;gap:8px;margin:4px 0;padding-left:8px"><span>•</span><span>${boldFormatted.slice(2)}</span></div>`;
      }
      return `<p style="margin:5px 0;line-height:1.7">${boldFormatted}</p>`;
    })
    .join('');

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(`<!doctype html>
<html lang="hi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    body { font-family: "Noto Sans Devanagari", system-ui, sans-serif; color: #0f172a; padding: 28px 36px; font-size: 13.5px; line-height: 1.7; }
    .header { border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { font-size: 11px; color: #4f46e5; font-weight: 700; letter-spacing: 0.04em; }
    .title { font-size: 22px; font-weight: 700; margin: 4px 0; color: #0f172a; }
    .sub { font-size: 12px; color: #475569; }
    .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; }
    @page { margin: 14mm; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">RBSE 90+ AI BOARD MASTER – CLASS 10 (2027)</div>
    <div class="title">${escapeHtml(title)}</div>
    <div class="sub">${escapeHtml(subtitle)}</div>
  </div>
  <div>${htmlBody}</div>
  <div class="footer">नोट: यह सामग्री विद्यार्थी की तैयारी हेतु AI-सहायता प्राप्त रिवीज़न नोट्स है। आधिकारिक RBSE 2027 ब्लूप्रिंट और पाठ्यपुस्तक से मिलान अवश्य करें।</div>
</body>
</html>`);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (iframe.parentNode) document.body.removeChild(iframe);
    }, 1500);
  }, 450);
}
