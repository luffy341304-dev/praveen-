import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import * as pdfParsePkg from 'pdf-parse';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-helium';
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_AI_DOC_BYTES = 8 * 1024 * 1024;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

// Shared Gemini client initialized strictly server-side
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sendAiError(res: Response, err: unknown, fallbackHi: string) {
  const message = err instanceof Error ? err.message : String(err);
  const statusMatch = message.match(/\b(400|401|403|404|429|500|502|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || status === 403) {
    return res.status(403).json({
      error: 'AI सेवा के लिए API कुंजी अमान्य है या अनुमति नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY जांचें।',
      code: 'API_KEY_INVALID',
    });
  }
  if (message.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return res.status(429).json({
      error: 'AI अनुरोध सीमा (quota) अभी पूरी हो गई है। कृपया थोड़ी देर बाद पुनः प्रयास करें या Settings > Secrets में बिलिंग-सक्षम कुंजी चुनें।',
      code: 'RATE_LIMITED',
    });
  }
  return res.status(status >= 400 && status < 600 ? status : 500).json({
    error: fallbackHi,
    detail: process.env.NODE_ENV === 'production' ? undefined : message.slice(0, 240),
  });
}

function safeStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf('{');
    const arrStart = trimmed.indexOf('[');
    const firstIdx =
      start === -1 ? arrStart : arrStart === -1 ? start : Math.min(start, arrStart);
    if (firstIdx !== -1) {
      const endObj = trimmed.lastIndexOf('}');
      const endArr = trimmed.lastIndexOf(']');
      const lastIdx = Math.max(endObj, endArr);
      if (lastIdx > firstIdx) {
        try {
          return JSON.parse(trimmed.slice(firstIdx, lastIdx + 1)) as T;
        } catch {
          return fallback;
        }
      }
    }
    return fallback;
  }
}

async function runWithRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (retries > 0 && (msg.includes('503') || msg.includes('500') || msg.includes('ETIMEDOUT'))) {
      await new Promise((r) => setTimeout(r, 700));
      return runWithRetry(fn, retries - 1);
    }
    throw err;
  }
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, aiConfigured: Boolean(getAiClient()) });
});

// Safe PDF upload config (memoryStorage, PDF only, 15MB cap)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PDF_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.mimetype === 'application/pdf' || ext === '.pdf') {
      cb(null, true);
    } else {
      cb(new Error('केवल PDF फ़ाइल (.pdf) अपलोड करने की अनुमति है।'));
    }
  },
});

interface PdfParseResultLike {
  text?: string;
  total?: number;
  pages?: Array<{ text?: string }>;
}

interface PdfParseConstructor {
  new (options: { data: Buffer }): {
    getText: () => Promise<PdfParseResultLike>;
    destroy?: () => Promise<void>;
  };
}

app.post('/api/pdf/extract', (req: Request, res: Response) => {
  upload.single('file')(req, res, async (uploadErr: unknown) => {
    if (uploadErr) {
      const msg =
        uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE'
          ? 'फ़ाइल का आकार 15 MB से अधिक नहीं होना चाहिए।'
          : uploadErr instanceof Error
            ? uploadErr.message
            : 'PDF अपलोड विफल रहा।';
      return res.status(400).json({ error: msg });
    }

    const file = req.file;
    if (!file || !file.buffer) {
      return res.status(400).json({ error: 'कृपया एक मान्य PDF फ़ाइल चुनें।' });
    }

    const useAiOcr = req.body?.useAiOcr === 'true' || req.body?.useAiOcr === true;
    const fileName = safeStr(path.basename(file.originalname || 'document.pdf'), 180);

    try {
      let extractedText = '';
      let pageCount = 0;
      let method: 'text-layer' | 'ai-ocr' = 'text-layer';

      // Extract embedded text layer via pdf-parse v2
      try {
        const mod = pdfParsePkg as unknown as { PDFParse?: PdfParseConstructor };
        if (typeof mod.PDFParse === 'function') {
          const parser = new mod.PDFParse({ data: file.buffer });
          const parsed = await parser.getText();
          if (typeof parser.destroy === 'function') {
            await parser.destroy().catch(() => {});
          }
          extractedText = (parsed?.text || '').replace(/\r\n/g, '\n').trim();
          pageCount = Number(parsed?.total || parsed?.pages?.length || 0);
        }
      } catch {
        // Text-layer extraction may fail on scanned/encrypted PDFs; fall back to AI OCR if possible
      }

      const needsAiFallback = useAiOcr || extractedText.length < 60;
      if (needsAiFallback && file.buffer.length <= MAX_AI_DOC_BYTES) {
        const ai = getAiClient();
        if (ai) {
          try {
            const base64Pdf = file.buffer.toString('base64');
            const interaction = await runWithRetry(() =>
              ai.interactions.create({
                model: MODEL_NAME,
                system_instruction:
                  'आप एक सटीक PDF टेक्स्ट और हिंदी OCR विशेषज्ञ हैं। दिए गए PDF दस्तावेज़ से सारा पठनीय पाठ ज्यों का त्यों निकालें। विशेषकर हिंदी (देवनागरी), अंग्रेजी, प्रश्न संख्या, अंक वितरण और तालिकाओं को साफ़ पंक्तियों में लिखें। कोई भी जानकारी अपनी तरफ से न जोड़ें और न ही अनुमान लगाएँ।',
                input: [
                  {
                    type: 'document',
                    mime_type: 'application/pdf',
                    data: base64Pdf,
                  },
                  {
                    type: 'text',
                    text: 'इस PDF दस्तावेज़ का संपूर्ण पठनीय पाठ (सटीक अंक, प्रश्न, तालिकाएँ व शीर्षक सहित) साफ़ टेक्स्ट में निकालें।',
                  },
                ],
                store: false,
              })
            );
            const ocrText = (interaction.output_text || '').trim();
            if (ocrText.length > extractedText.length || useAiOcr) {
              extractedText = ocrText;
              method = 'ai-ocr';
            }
          } catch (ocrErr) {
            if (!extractedText) {
              return sendAiError(
                res,
                ocrErr,
                'इस स्कैन की गई PDF से AI OCR द्वारा पाठ नहीं निकाला जा सका।'
              );
            }
          }
        } else if (!extractedText) {
          return res.status(503).json({
            error:
              'यह PDF स्कैन की हुई प्रतीत होती है और इसमें सामान्य टेक्स्ट नहीं है। AI OCR के लिए GEMINI_API_KEY कॉन्फ़िगर होना आवश्यक है।',
          });
        }
      }

      if (!extractedText) {
        return res.status(422).json({
          error:
            'इस PDF से कोई पठनीय पाठ नहीं मिला। यदि फ़ाइल 8 MB से बड़ी स्कैन PDF है, तो कृपया छोटे हिस्सों में अपलोड करें या पाठ पेस्ट करें।',
        });
      }

      return res.json({
        fileName,
        sizeBytes: file.size,
        pageCount,
        method,
        charCount: extractedText.length,
        text: extractedText.slice(0, 60000),
      });
    } catch (err) {
      return sendAiError(res, err, 'PDF प्रोसेस करने में त्रुटि आई। कृपया पुनः प्रयास करें।');
    }
  });
});

// 1. AI Hindi Teacher
app.post('/api/ai/teacher', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'AI शिक्षक अभी उपलब्ध नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY सेट करें।',
    });
  }

  const question = safeStr(req.body?.question, 3000);
  if (!question) {
    return res.status(400).json({ error: 'कृपया अपना प्रश्न या विषय लिखें।' });
  }

  const subject = safeStr(req.body?.subject, 80) || 'सामान्य';
  const chapter = safeStr(req.body?.chapter, 160);
  const mode = safeStr(req.body?.mode, 40) || 'doubt';
  const blueprintContext = safeStr(req.body?.blueprintContext, 4000);
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];

  const modeInstructions: Record<string, string> = {
    explain: 'इस अध्याय/विषय को बहुत सरल, स्पष्ट और कक्षा 10 के स्तर की हिंदी में समझाएँ। मुख्य बिंदु, सरल परिभाषाएँ और याद रखने की ट्रिक दें।',
    step_by_step: 'कठिन टॉपिक को चरण-दर-चरण (Step 1, Step 2, Step 3...) बेहद आसान भाषा में समझाएँ।',
    example: 'सरल दैनिक जीवन के उदाहरणों और बोर्ड परीक्षा में लिखने योग्य सटीक उत्तर शैली के साथ समझाएँ।',
    solve: 'पाठ्यपुस्तक के इस प्रश्न को पूर्ण बोर्ड-उत्तर प्रारूप में हल करें: मुख्य अवधारणा, चरणबद्ध हल और अंतिम निष्कर्ष।',
    math_calc: 'गणितीय/विज्ञान संख्यात्मक प्रश्न को स्पष्ट चरणों में हल करें: दिया है, सूत्र, गणना (हर चरण अलग पंक्ति में), इकाई और अंतिम उत्तर।',
    revision_notes: 'परीक्षा की दृष्टि से त्वरित रिवीज़न नोट्स तैयार करें: मुख्य परिभाषाएँ, महत्वपूर्ण सूत्र/तारीखें, संक्षिप्त बिंदु और सामान्य गलतियाँ।',
    doubt: 'विद्यार्थी के प्रश्न का सीधा, सटीक, सहानुभूतिपूर्ण और सरल हिंदी में उत्तर दें।',
  };

  const systemInstruction = `आप "AI गुरु जी" हैं — राजस्थान बोर्ड (RBSE) कक्षा 10 (2027) हिंदी माध्यम के एक अनुभवी, धैर्यवान और प्रेरणादायक शिक्षक।

महत्वपूर्ण नियम:
1. पूरा उत्तर सरल, शुद्ध और स्पष्ट हिंदी (देवनागरी) में दें। जहाँ विज्ञान/गणित के तकनीकी शब्द या अंग्रेजी विषय आवश्यक हो, वहाँ कोष्ठक में सरल हिंदी अर्थ भी लिखें।
2. यदि आधिकारिक RBSE 2027 ब्लूप्रिंट अपलोड नहीं है, तो कभी भी अपनी तरफ से कोई "आधिकारिक 2027 अंक वितरण" या "बोर्ड द्वारा तय पैटर्न" न गढ़ें और न ही किसी प्रश्न के 2027 में आने की गारंटी दें।
3. उत्तर को साफ़ शीर्षकों (##), बुलेट बिंदुओं (-), और सूत्र/उदाहरणों के साथ व्यवस्थित रखें।
4. गणितीय समीकरणों को साफ़-सुथरे टेक्स्ट रूप में लिखें (जैसे: a² + b² = c²)।
5. कार्य मोड: ${modeInstructions[mode] || modeInstructions.doubt}
${blueprintContext ? `\nविद्यार्थी द्वारा अपलोड किए गए आधिकारिक दस्तावेज़ का संदर्भ:\n${blueprintContext}` : '\nनोट: विद्यार्थी ने अभी इस विषय का आधिकारिक 2027 ब्लूप्रिंट अपलोड नहीं किया है।'}
विषय: ${subject}${chapter ? ` | अध्याय: ${chapter}` : ''}`;

  try {
    const historyLines = rawHistory
      .filter((m: unknown) => m && typeof m === 'object' && typeof (m as { text?: unknown }).text === 'string')
      .map((m: { role?: string; text: string }) =>
        `${m.role === 'assistant' ? 'शिक्षक' : 'विद्यार्थी'}: ${safeStr(m.text, 1200)}`
      )
      .join('\n\n');

    const promptText = historyLines
      ? `पिछली बातचीत:\n${historyLines}\n\nविद्यार्थी का नया प्रश्न:\n${question}`
      : question;

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        input: promptText,
        store: false,
      })
    );

    const answer = (interaction.output_text || '').trim();
    if (!answer) {
      return res.status(502).json({ error: 'AI से खाली उत्तर प्राप्त हुआ। कृपया पुनः प्रयास करें।' });
    }

    return res.json({ answer });
  } catch (err) {
    return sendAiError(res, err, 'AI शिक्षक से उत्तर प्राप्त करने में समस्या आई।');
  }
});

// 2. Generate Chapter-wise Important Questions (Strictly structured JSON)
app.post('/api/ai/generate-questions', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'प्रश्न जनरेटर अभी उपलब्ध नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY सेट करें।',
    });
  }

  const subject = safeStr(req.body?.subject, 80);
  const chapter = safeStr(req.body?.chapter, 180);
  const category = safeStr(req.body?.category, 40) || 'mixed';
  const count = Math.min(Math.max(Number(req.body?.count || 6), 2), 12);
  const blueprintContext = safeStr(req.body?.blueprintContext, 4000);

  if (!subject || !chapter) {
    return res.status(400).json({ error: 'कृपया विषय और अध्याय चुनें।' });
  }

  const categoryLabels: Record<string, string> = {
    mcq: 'बहुविकल्पीय प्रश्न (MCQ - 1 अंक)',
    very_short: 'अतिलघूत्तरात्मक प्रश्न (Very Short Answer)',
    short: 'लघूत्तरात्मक प्रश्न (Short Answer)',
    long: 'दीर्घ उत्तरीय / निबंधात्मक प्रश्न (Long Answer)',
    objective: 'वस्तुनिष्ठ / रिक्त स्थान / सही-गलत प्रश्न',
    numerical: 'संख्यात्मक प्रश्न (Numericals)',
    map: 'मानचित्र आधारित प्रश्न (Map-based for SST)',
    mixed: 'मिश्रित अभ्यास प्रश्न (MCQ, अतिलघूत्तरात्मक, लघूत्तरात्मक, दीर्घ उत्तरीय)',
  };

  const hasBlueprint = Boolean(blueprintContext);

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `आप RBSE कक्षा 10 हिंदी माध्यम अभ्यास प्रश्न निर्माता हैं।
नियम:
- सभी प्रश्न और उत्तर सरल, शुद्ध हिंदी में लिखें (अंग्रेज़ी विषय में प्रश्न अंग्रेज़ी में और सरल हिंदी अर्थ/व्याख्या साथ में दें)।
- कभी भी यह दावा न करें कि कोई प्रश्न 2027 की बोर्ड परीक्षा में निश्चित रूप से आएगा।
- यदि आधिकारिक ब्लूप्रिंट नहीं दिया गया है, तो अंक (suggestedMarks) केवल "अभ्यास हेतु अनुमानित" हैं, आधिकारिक नहीं।
${hasBlueprint ? `अपलोड किए गए आधिकारिक दस्तावेज़ का संदर्भ:\n${blueprintContext}` : 'आधिकारिक 2027 ब्लूप्रिंट अपलोड नहीं किया गया है।'}` ,
        input: `विषय: ${subject}\nअध्याय: ${chapter}\nप्रश्न श्रेणी: ${categoryLabels[category] || categoryLabels.mixed}\nकुल प्रश्न संख्या: ${count}\n\nबोर्ड-स्तरीय अभ्यास प्रश्न, स्पष्ट उत्तर और संक्षिप्त व्याख्याएँ तैयार करें। MCQ प्रश्नों के लिए 4 विकल्प (options) और सही विकल्प सूचकांक (correctIndex: 0-3) अवश्य दें।`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: {
                      type: 'string',
                      description: 'mcq | very_short | short | long | objective | numerical | map',
                    },
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                    answer: { type: 'string' },
                    explanation: { type: 'string' },
                    suggestedMarks: { type: 'number' },
                    topic: { type: 'string' },
                    difficulty: { type: 'string', description: 'आसान | मध्यम | कठिन' },
                  },
                  required: ['type', 'question', 'answer', 'explanation', 'suggestedMarks', 'topic'],
                },
              },
            },
            required: ['questions'],
          },
        },
      })
    );

    const parsed = safeJsonParse<{ questions?: unknown[] }>(interaction.output_text, { questions: [] });
    return res.json({
      source: hasBlueprint ? 'blueprint-assisted-ai' : 'ai-practice',
      hasBlueprint,
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
    });
  } catch (err) {
    return sendAiError(res, err, 'प्रश्न तैयार करने में समस्या आई। कृपया पुनः प्रयास करें।');
  }
});

// 3. Generate Revision Notes (Downloadable / Printable Hindi PDF)
app.post('/api/ai/generate-notes', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'नोट्स जनरेटर अभी उपलब्ध नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY सेट करें।',
    });
  }

  const subject = safeStr(req.body?.subject, 80);
  const chapter = safeStr(req.body?.chapter, 180);
  const extraContext = safeStr(req.body?.context, 5000);

  if (!subject || !chapter) {
    return res.status(400).json({ error: 'कृपया विषय और अध्याय चुनें।' });
  }

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          'आप RBSE कक्षा 10 हिंदी माध्यम के सर्वश्रेष्ठ नोट्स लेखक हैं। स्पष्ट, संक्षिप्त और परीक्षा-उपयोगी रिवीज़न नोट्स सरल हिंदी में तैयार करें। कोई भी फर्जी आधिकारिक ब्लूप्रिंट या गारंटीड प्रश्न दावा न करें।',
        input: `विषय: ${subject}\nअध्याय: ${chapter}${extraContext ? `\nअतिरिक्त संदर्भ सामग्री:\n${extraContext}` : ''}\n\nइस अध्याय के पूर्ण रिवीज़न नोट्स इस संरचना में दें:\n## 1. अध्याय का सारांश\n## 2. मुख्य परिभाषाएँ एवं शब्दावली\n## 3. महत्वपूर्ण सूत्र / तिथियाँ / तथ्य\n## 4. प्रमुख अंतर एवं तुलना\n## 5. त्वरित याद रखने योग्य बिंदु\n## 6. अभ्यास हेतु संक्षिप्त प्रश्न-उत्तर`,
        store: false,
      })
    );

    const notes = (interaction.output_text || '').trim();
    if (!notes) {
      return res.status(502).json({ error: 'नोट्स प्राप्त नहीं हो सके। कृपया पुनः प्रयास करें।' });
    }
    return res.json({ notes, subject, chapter });
  } catch (err) {
    return sendAiError(res, err, 'रिवीज़न नोट्स तैयार करने में समस्या आई।');
  }
});

// 4. Generate Realistic Mock Test
app.post('/api/ai/generate-mock-test', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'मॉक टेस्ट जनरेटर अभी उपलब्ध नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY सेट करें।',
    });
  }

  const subject = safeStr(req.body?.subject, 80);
  const chapters = Array.isArray(req.body?.chapters)
    ? req.body.chapters.map((c: unknown) => safeStr(c, 150)).filter(Boolean).slice(0, 12)
    : [];
  const questionCount = Math.min(Math.max(Number(req.body?.questionCount || 10), 5), 25);
  const testType = safeStr(req.body?.testType, 40) || 'chapter';
  const blueprintContext = safeStr(req.body?.blueprintContext, 4000);

  if (!subject) {
    return res.status(400).json({ error: 'कृपया विषय चुनें।' });
  }

  const hasBlueprint = Boolean(blueprintContext);

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `आप RBSE कक्षा 10 हिंदी माध्यम मॉक टेस्ट निर्माता हैं। सटीक, संतुलित और स्व-जाँच योग्य MCQ प्रश्न तैयार करें।
प्रत्येक प्रश्न में 4 अलग-अलग विकल्प, सही उत्तर सूचकांक (0-3), सरल हिंदी व्याख्या और संबंधित अध्याय/टॉपिक नाम अवश्य दें।
${hasBlueprint ? `अपलोड किए गए आधिकारिक ब्लूप्रिंट का संदर्भ:\n${blueprintContext}` : 'नोट: आधिकारिक 2027 ब्लूप्रिंट अपलोड नहीं है, इसलिए यह अभ्यास टेस्ट है (DEMO/AI अभ्यास)।'}`,
        input: `विषय: ${subject}\nटेस्ट प्रकार: ${testType}\nअध्याय: ${chapters.length ? chapters.join(', ') : 'संपूर्ण पाठ्यक्रम'}\nकुल MCQ प्रश्न: ${questionCount}\n\nप्रत्येक प्रश्न 1 अंक का रखें।`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                    topic: { type: 'string' },
                    chapter: { type: 'string' },
                    marks: { type: 'number' },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation', 'topic', 'chapter'],
                },
              },
            },
            required: ['title', 'questions'],
          },
        },
      })
    );

    const parsed = safeJsonParse<{ title?: string; questions?: unknown[] }>(
      interaction.output_text,
      { title: `${subject} अभ्यास टेस्ट`, questions: [] }
    );

    return res.json({
      title: parsed.title || `${subject} अभ्यास टेस्ट`,
      hasBlueprint,
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
    });
  } catch (err) {
    return sendAiError(res, err, 'मॉक टेस्ट तैयार करने में समस्या आई। कृपया पुनः प्रयास करें।');
  }
});

// 5. Analyze Uploaded PYQs (Historical Analysis Only)
app.post('/api/ai/analyze-pyq', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'PYQ विश्लेषण सेवा अभी उपलब्ध नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY सेट करें।',
    });
  }

  const subject = safeStr(req.body?.subject, 80) || 'सामान्य';
  const rawPapers = Array.isArray(req.body?.papers) ? req.body.papers.slice(0, 6) : [];
  if (rawPapers.length === 0) {
    return res.status(400).json({ error: 'विश्लेषण के लिए कम से कम एक पिछले वर्ष का प्रश्न पत्र अपलोड करें।' });
  }

  const combinedPapers = rawPapers
    .map((p: { year?: unknown; fileName?: unknown; text?: unknown }, idx: number) => {
      const yr = safeStr(String(p?.year || ''), 12) || `पेपर-${idx + 1}`;
      const name = safeStr(p?.fileName, 120);
      const text = safeStr(p?.text, 10000);
      return `=== वर्ष: ${yr} | फ़ाइल: ${name} ===\n${text}`;
    })
    .join('\n\n');

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `आप एक निष्पक्ष RBSE पिछले वर्षों के प्रश्न पत्र (PYQ) विश्लेषक हैं।
सख्त नियम:
1. केवल विद्यार्थी द्वारा दिए गए प्रश्न पत्रों के पाठ का ही विश्लेषण करें। कोई काल्पनिक वर्ष, अंक या प्रश्न न जोड़ें।
2. स्पष्ट रखें कि यह केवल ऐतिहासिक विश्लेषण (Historical Analysis) है और इन प्रश्नों के 2027 में आने की कोई गारंटी नहीं है।
3. संपूर्ण आउटपुट सरल हिंदी में दें।`,
        input: `विषय: ${subject}\n\nअपलोड किए गए प्रश्न पत्र:\n${combinedPapers}\n\nकृपया इन प्रश्न पत्रों से: बार-बार पूछे गए प्रश्न, सर्वाधिक पूछे गए अध्याय, महत्वपूर्ण विषय, प्रश्न प्रकार वितरण, अंक वितरण (यदि पाठ में दिखें) और वर्ष-वार रुझान निकालें।`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              disclaimer: { type: 'string' },
              repeatedQuestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    yearsSeen: { type: 'array', items: { type: 'string' } },
                    chapter: { type: 'string' },
                    frequency: { type: 'integer' },
                  },
                  required: ['question', 'yearsSeen', 'frequency'],
                },
              },
              frequentChapters: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    chapter: { type: 'string' },
                    questionCount: { type: 'integer' },
                    totalMarksSeen: { type: 'number' },
                    keyTopics: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['chapter', 'questionCount'],
                },
              },
              questionTypes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string' },
                    count: { type: 'integer' },
                    marks: { type: 'number' },
                  },
                  required: ['type', 'count'],
                },
              },
              yearWiseTrends: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    year: { type: 'string' },
                    totalQuestionsFound: { type: 'integer' },
                    totalMarksFound: { type: 'number' },
                    observations: { type: 'string' },
                  },
                  required: ['year', 'observations'],
                },
              },
              importantTopics: { type: 'array', items: { type: 'string' } },
            },
            required: ['summary', 'repeatedQuestions', 'frequentChapters', 'questionTypes', 'importantTopics'],
          },
        },
      })
    );

    const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});
    return res.json({
      analysis: parsed,
      paperCount: rawPapers.length,
    });
  } catch (err) {
    return sendAiError(res, err, 'PYQ विश्लेषण करने में समस्या आई। कृपया पुनः प्रयास करें।');
  }
});

// 6. Extract Official Blueprint / Syllabus / Model Paper Structure
app.post('/api/ai/extract-blueprint', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'ब्लूप्रिंट पार्सर अभी उपलब्ध नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY सेट करें।',
    });
  }

  const docType = safeStr(req.body?.docType, 40) || 'blueprint';
  const subject = safeStr(req.body?.subject, 80) || 'अनिर्दिष्ट';
  const text = safeStr(req.body?.text, 30000);

  if (!text || text.length < 30) {
    return res.status(400).json({ error: 'दस्तावेज़ का पाठ बहुत छोटा है। कृपया पूर्ण PDF अपलोड करें या पाठ पेस्ट करें।' });
  }

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `आप आधिकारिक RBSE दस्तावेज़ स्ट्रक्चरिंग विशेषज्ञ हैं।
अति-महत्वपूर्ण नियम:
1. केवल दिए गए पाठ में स्पष्ट रूप से लिखे गए अंक, अध्याय भार, प्रश्न प्रकार, कुल अंक और समय ही निकालें।
2. कोई भी अनुपलब्ध मान कभी भी अनुमान से या पुरानी याददाश्त से न भरें। यदि कोई जानकारी पाठ में नहीं है, तो उसे 0 या खाली स्ट्रिंग रखें और notes में स्पष्ट लिखें कि वह जानकारी दस्तावेज़ में नहीं मिली।
3. सभी विवरण सरल हिंदी में प्रस्तुत करें।`,
        input: `दस्तावेज़ प्रकार: ${docType}\nविषय: ${subject}\n\nनिकाला गया पाठ:\n${text}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedYear: { type: 'string' },
              detectedSubject: { type: 'string' },
              totalMarks: { type: 'number' },
              duration: { type: 'string' },
              examDateFound: { type: 'string' },
              chapterWeightage: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    chapterName: { type: 'string' },
                    marks: { type: 'number' },
                    questionCount: { type: 'integer' },
                    notes: { type: 'string' },
                  },
                  required: ['chapterName', 'marks'],
                },
              },
              questionFormatBreakdown: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    category: { type: 'string' },
                    count: { type: 'integer' },
                    marksEach: { type: 'number' },
                    totalMarks: { type: 'number' },
                  },
                  required: ['category', 'count'],
                },
              },
              missingInfoWarnings: { type: 'array', items: { type: 'string' } },
              summary: { type: 'string' },
            },
            required: ['summary', 'chapterWeightage', 'questionFormatBreakdown', 'missingInfoWarnings'],
          },
        },
      })
    );

    const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});
    return res.json({ structured: parsed });
  } catch (err) {
    return sendAiError(res, err, 'ब्लूप्रिंट संरचना निकालने में समस्या आई। कृपया पुनः प्रयास करें।');
  }
});

// =========================================================================
// 7. Official RBSE 2026-27 Blueprint Paper Generator APIs
// =========================================================================

interface ServerSectionSpec {
  code: string;
  title: string;
  questionType: string;
  questionCount: number;
  marksPerQuestion: number;
  totalMarks: number;
  internalChoiceCount: number;
  isCaseBased: boolean;
  instructions?: string;
}

interface ServerQuestion {
  id: string;
  number: number;
  sectionCode: string;
  type: string;
  question: string;
  options?: string[];
  orAlternative?: string;
  orAlternativeOptions?: string[];
  casePassage?: string;
  marks: number;
  chapter: string;
  competency?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  diagramHint?: string;
}

interface ServerPaperSection {
  code: string;
  title: string;
  instructions?: string;
  totalMarks: number;
  questions: ServerQuestion[];
}

interface ServerBlueprintInput {
  id?: string;
  session?: string;
  subjectCode?: string;
  fileName?: string;
  status?: 'draft' | 'verified';
  totalTheoryMarks?: number;
  internalAssessmentMarks?: number;
  durationMinutes?: number;
  durationLabel?: string;
  sections?: ServerSectionSpec[];
  chapterWeightage?: Array<{ chapterName: string; marks: number; questionCount?: number }>;
  competencyWeightage?: Array<{ competency: string; percent?: number; marks?: number }>;
  difficultyDistribution?: { easy?: number; medium?: number; hard?: number };
  generalInstructions?: string[];
  updatedAtStr?: string;
}

function validateBlueprintPaperOnServer(
  sections: ServerPaperSection[],
  blueprint: ServerBlueprintInput | null,
  isFullBoardModel: boolean,
  durationMinutes: number,
  generalInstructions: string[]
) {
  const allQuestions = sections.flatMap((s) => s.questions || []);
  const computedQuestionCount = allQuestions.length;
  const computedTotalMarks = allQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);

  const checks: Array<{
    id: string;
    label: string;
    passed: boolean;
    detail: string;
    required: boolean;
  }> = [];

  if (!isFullBoardModel || !blueprint) {
    const uniqueTexts = new Set(allQuestions.map((q) => (q.question || '').trim().toLowerCase()));
    const sectionSumsOk = sections.every((s) => {
      const qSum = (s.questions || []).reduce((acc, q) => acc + (Number(q.marks) || 0), 0);
      return Math.abs(qSum - (Number(s.totalMarks) || 0)) < 0.01;
    });

    checks.push(
      {
        id: 'total_marks',
        label: 'कुल अंक योग (Total Marks)',
        passed: computedTotalMarks > 0 && sectionSumsOk,
        detail: `गणित योग: ${computedTotalMarks} अंक`,
        required: true,
      },
      {
        id: 'question_count',
        label: 'प्रश्न संख्या (Question Count)',
        passed: computedQuestionCount > 0,
        detail: `कुल ${computedQuestionCount} प्रश्न तैयार हुए`,
        required: true,
      },
      {
        id: 'no_duplicates',
        label: 'दोहराव रहित प्रश्न (No Duplicates)',
        passed: uniqueTexts.size === computedQuestionCount,
        detail:
          uniqueTexts.size === computedQuestionCount
            ? 'सभी प्रश्न अद्वितीय हैं'
            : `${computedQuestionCount - uniqueTexts.size} संभावित दोहराए प्रश्न मिले`,
        required: false,
      },
      {
        id: 'duration_instructions',
        label: 'समय व निर्देश (Duration & Instructions)',
        passed: durationMinutes > 0 && generalInstructions.length > 0,
        detail: `${durationMinutes} मिनट · ${generalInstructions.length} निर्देश`,
        required: true,
      }
    );

    const compliant = checks.filter((c) => c.required).every((c) => c.passed);
    return {
      compliant,
      checks,
      summary: compliant
        ? `अभ्यास पेपर सत्यापित है (${computedQuestionCount} प्रश्न, ${computedTotalMarks} अंक)।`
        : 'अभ्यास पेपर के कुछ अनिवार्य मानक पूरे नहीं हुए।',
      computedTotalMarks,
      expectedTotalMarks: null,
      computedQuestionCount,
      expectedQuestionCount: null,
    };
  }

  const bpSections = Array.isArray(blueprint.sections) ? blueprint.sections : [];
  const expectedTotalMarks = Number(blueprint.totalTheoryMarks) || bpSections.reduce((s, x) => s + (Number(x.totalMarks) || 0), 0);
  const expectedQuestionCount = bpSections.reduce((s, x) => s + (Number(x.questionCount) || 0), 0);

  // 1. Total marks match
  checks.push({
    id: 'total_marks',
    label: 'कुल अंक मिलान (Total Marks Match)',
    passed: Math.abs(computedTotalMarks - expectedTotalMarks) < 0.01,
    detail: `आधिकारिक: ${expectedTotalMarks} | जनरेटेड: ${computedTotalMarks}`,
    required: true,
  });

  // 2. Question count match
  checks.push({
    id: 'question_count',
    label: 'कुल प्रश्न संख्या (Total Question Count)',
    passed: computedQuestionCount === expectedQuestionCount,
    detail: `आधिकारिक: ${expectedQuestionCount} | जनरेटेड: ${computedQuestionCount}`,
    required: true,
  });

  // 3. Per-question marks match
  const badMarksQuestions: number[] = [];
  bpSections.forEach((spec) => {
    const matched = sections.find((s) => s.code === spec.code);
    if (!matched) return;
    matched.questions.forEach((q) => {
      if (Math.abs((Number(q.marks) || 0) - (Number(spec.marksPerQuestion) || 0)) > 0.01) {
        badMarksQuestions.push(q.number);
      }
    });
  });
  checks.push({
    id: 'per_question_marks',
    label: 'प्रत्येक प्रश्न के अंक (Marks Per Question)',
    passed: badMarksQuestions.length === 0,
    detail:
      badMarksQuestions.length === 0
        ? 'सभी प्रश्नों के अंक आधिकारिक डिज़ाइन के अनुरूप हैं'
        : `गलत अंक वाले प्रश्न: ${badMarksQuestions.join(', ')}`,
    required: true,
  });

  // 4. Section-wise marks add up correctly
  const sectionMismatch: string[] = [];
  bpSections.forEach((spec) => {
    const matched = sections.find((s) => s.code === spec.code);
    if (!matched) {
      sectionMismatch.push(`${spec.code} अनुपस्थित`);
      return;
    }
    const qSum = matched.questions.reduce((acc, q) => acc + (Number(q.marks) || 0), 0);
    if (matched.questions.length !== Number(spec.questionCount) || Math.abs(qSum - Number(spec.totalMarks)) > 0.01) {
      sectionMismatch.push(`${spec.code}: ${matched.questions.length}/${spec.questionCount} प्रश्न, ${qSum}/${spec.totalMarks} अंक`);
    }
  });
  checks.push({
    id: 'section_marks',
    label: 'खण्ड-वार अंक योग (Section-wise Marks)',
    passed: sectionMismatch.length === 0,
    detail: sectionMismatch.length === 0 ? 'सभी खण्ड Blueprint के अनुरूप हैं' : sectionMismatch.join(' | '),
    required: true,
  });

  // 5. Chapter weightage check (if officially provided)
  const cw = Array.isArray(blueprint.chapterWeightage) ? blueprint.chapterWeightage.filter((c) => c.marks > 0) : [];
  if (cw.length > 0) {
    const missingChapters = cw.filter((c) => {
      const needle = (c.chapterName || '').trim().toLowerCase().slice(0, 12);
      return !allQuestions.some((q) => (q.chapter || '').toLowerCase().includes(needle));
    });
    checks.push({
      id: 'chapter_weightage',
      label: 'अध्याय-वार भार (Chapter Weightage)',
      passed: missingChapters.length === 0,
      detail:
        missingChapters.length === 0
          ? `सभी ${cw.length} भारित अध्याय शामिल हैं`
          : `छूटे अध्याय: ${missingChapters.map((m) => m.chapterName).slice(0, 4).join(', ')}`,
      required: false,
    });
  } else {
    checks.push({
      id: 'chapter_weightage',
      label: 'अध्याय-वार भार (Chapter Weightage)',
      passed: true,
      detail: 'आधिकारिक Blueprint में अलग अध्याय भार निर्दिष्ट नहीं था',
      required: false,
    });
  }

  // 6. Difficulty distribution check (if specified)
  const diff = blueprint.difficultyDistribution || {};
  const hasDiff = (Number(diff.easy) || 0) + (Number(diff.medium) || 0) + (Number(diff.hard) || 0) > 0;
  if (hasDiff) {
    const easyC = allQuestions.filter((q) => q.difficulty === 'easy').length;
    const medC = allQuestions.filter((q) => q.difficulty === 'medium').length;
    const hardC = allQuestions.filter((q) => q.difficulty === 'hard').length;
    checks.push({
      id: 'difficulty',
      label: 'कठिनाई वितरण (Difficulty Distribution)',
      passed: easyC > 0 || medC > 0 || hardC > 0,
      detail: `आसान: ${easyC}, मध्यम: ${medC}, कठिन: ${hardC}`,
      required: false,
    });
  } else {
    checks.push({
      id: 'difficulty',
      label: 'कठिनाई वितरण (Difficulty Distribution)',
      passed: true,
      detail: 'Blueprint में कठिनाई प्रतिशत अनिवार्य नहीं था',
      required: false,
    });
  }

  // 7. Required case-based questions
  const requiredCaseCount = bpSections
    .filter((s) => s.isCaseBased || s.questionType === 'case_based')
    .reduce((sum, s) => sum + (Number(s.questionCount) || 0), 0);
  const actualCaseCount = allQuestions.filter((q) => q.type === 'case_based' || Boolean(q.casePassage)).length;
  checks.push({
    id: 'case_based',
    label: 'केस-आधारित प्रश्न (Case-Based Questions)',
    passed: actualCaseCount >= requiredCaseCount,
    detail: `आवश्यक: ${requiredCaseCount} | शामिल: ${actualCaseCount}`,
    required: requiredCaseCount > 0,
  });

  // 8. Internal choices
  const requiredChoiceCount = bpSections.reduce((sum, s) => sum + (Number(s.internalChoiceCount) || 0), 0);
  const actualChoiceCount = allQuestions.filter((q) => Boolean(q.orAlternative && q.orAlternative.trim())).length;
  checks.push({
    id: 'internal_choices',
    label: 'आंतरिक विकल्प (Internal Choices / अथवा)',
    passed: actualChoiceCount >= requiredChoiceCount,
    detail: `आवश्यक: ${requiredChoiceCount} | शामिल: ${actualChoiceCount}`,
    required: requiredChoiceCount > 0,
  });

  // 9. Duration and instructions
  const expectedDuration = Number(blueprint.durationMinutes) || 0;
  checks.push({
    id: 'duration_instructions',
    label: 'समय अवधि व निर्देश (Duration & Instructions)',
    passed: expectedDuration > 0 && durationMinutes === expectedDuration && generalInstructions.length > 0,
    detail: `आधिकारिक समय: ${expectedDuration} मि. | पेपर समय: ${durationMinutes} मि. | निर्देश: ${generalInstructions.length}`,
    required: true,
  });

  const compliant = checks.filter((c) => c.required).every((c) => c.passed);
  return {
    compliant,
    checks,
    summary: compliant
      ? `यह प्रश्न-पत्र आधिकारिक RBSE Blueprint मानकों पर खरा उतरा है (${computedQuestionCount} प्रश्न, ${computedTotalMarks} अंक)।`
      : 'सत्यापन असफल: यह प्रश्न-पत्र आधिकारिक Blueprint से पूर्णतः मेल नहीं खाता। कृपया पुनः जनरेट करें या एडमिन से Blueprint जांचवाएं।',
    computedTotalMarks,
    expectedTotalMarks,
    computedQuestionCount,
    expectedQuestionCount,
  };
}

// 7a. Dynamic Subject-wise Official Blueprint Extraction (Strict Anti-Hallucination)
app.post('/api/ai/extract-official-blueprint', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'ब्लूप्रिंट निष्कर्षण सेवा उपलब्ध नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY कॉन्फ़िगर करें।',
    });
  }

  const text = safeStr(req.body?.text, 38000);
  const subjectName = safeStr(req.body?.subjectName, 80) || 'अनिर्दिष्ट';
  const session = safeStr(req.body?.session, 20) || '2026-27';
  const medium = req.body?.medium === 'en' ? 'en' : 'hi';
  const docType = safeStr(req.body?.docType, 40) || 'blueprint';

  if (!text || text.length < 40) {
    return res.status(400).json({
      error: 'दस्तावेज़ का पाठ बहुत छोटा या अपठनीय है। कृपया स्पष्ट PDF अपलोड करें या पूरा पाठ पेस्ट करें।',
    });
  }

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `आप राजस्थान माध्यमिक शिक्षा बोर्ड (RBSE) कक्षा 10 (${session}) के आधिकारिक दस्तावेज़ विश्लेषक हैं।
अति-सख्त नियम (Anti-Hallucination Policy):
1. केवल और केवल दिए गए दस्तावेज़ के पाठ में स्पष्ट रूप से लिखे गए मान ही निकालें।
2. यदि कोई जानकारी (जैसे विषय कोड, आंतरिक मूल्यांकन, कठिनाई प्रतिशत, अध्याय-वार अंक या खण्ड विवरण) पाठ में नहीं है, तो कभी अनुमान न लगाएँ — संख्या के लिए 0, स्ट्रिंग के लिए "" और उस फ़ील्ड का नाम missingFields सूची में लिखें।
3. प्रत्येक विषय का अलग Blueprint पैटर्न होता है — कोई सामान्य पैटर्न लागू न करें।
4. Question types केवल इन मानों में से चुनें: mcq, fill_blank, very_short, short, long, case_based, numerical, map, grammar, writing.
5. माध्यम के अनुसार निर्देश (${medium === 'en' ? 'English' : 'Hindi'}) स्पष्ट रूप से निकालें।`,
        input: `सत्र: ${session}\nकक्षा: 10\nविषय: ${subjectName}\nमाध्यम: ${medium === 'en' ? 'English Medium' : 'Hindi Medium'}\nदस्तावेज़ प्रकार: ${docType}\n\nनिकाला गया आधिकारिक पाठ:\n${text}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              subjectCode: { type: 'string' },
              totalTheoryMarks: { type: 'number' },
              internalAssessmentMarks: { type: 'number' },
              durationMinutes: { type: 'integer' },
              durationLabel: { type: 'string' },
              sections: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    code: { type: 'string' },
                    title: { type: 'string' },
                    questionType: { type: 'string' },
                    questionCount: { type: 'integer' },
                    marksPerQuestion: { type: 'number' },
                    totalMarks: { type: 'number' },
                    internalChoiceCount: { type: 'integer' },
                    isCaseBased: { type: 'boolean' },
                    instructions: { type: 'string' },
                  },
                  required: ['code', 'title', 'questionType', 'questionCount', 'marksPerQuestion', 'totalMarks'],
                },
              },
              chapterWeightage: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    chapterName: { type: 'string' },
                    marks: { type: 'number' },
                    questionCount: { type: 'integer' },
                  },
                  required: ['chapterName', 'marks'],
                },
              },
              competencyWeightage: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    competency: { type: 'string' },
                    percent: { type: 'number' },
                    marks: { type: 'number' },
                  },
                  required: ['competency'],
                },
              },
              difficultyDistribution: {
                type: 'object',
                properties: {
                  easy: { type: 'number' },
                  medium: { type: 'number' },
                  hard: { type: 'number' },
                },
              },
              generalInstructions: { type: 'array', items: { type: 'string' } },
              missingFields: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'totalTheoryMarks',
              'internalAssessmentMarks',
              'durationMinutes',
              'durationLabel',
              'sections',
              'chapterWeightage',
              'competencyWeightage',
              'difficultyDistribution',
              'generalInstructions',
              'missingFields',
            ],
          },
        },
      })
    );

    const extracted = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});
    return res.json({ extracted });
  } catch (err) {
    return sendAiError(res, err, 'आधिकारिक Blueprint संरचना निकालने में समस्या आई।');
  }
});

// 7b. Strict Blueprint-Based Smart Paper Generator + Answer Key
app.post('/api/ai/generate-blueprint-paper', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'पेपर जनरेटर अभी उपलब्ध नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY कॉन्फ़िगर करें।',
    });
  }

  const subjectId = safeStr(req.body?.subjectId, 20);
  const subjectName = safeStr(req.body?.subjectName, 80);
  const subjectCode = safeStr(req.body?.subjectCode, 20);
  const medium: 'hi' | 'en' = req.body?.medium === 'en' ? 'en' : 'hi';
  const paperMode = safeStr(req.body?.paperMode, 40) || 'chapter_wise';
  const session = safeStr(req.body?.session, 20) || '2026-27';
  const difficultyLevel = safeStr(req.body?.difficultyLevel, 20) || 'balanced';
  const selectedChapters = Array.isArray(req.body?.selectedChapters)
    ? req.body.selectedChapters.map((c: unknown) => safeStr(c, 160)).filter(Boolean).slice(0, 30)
    : [];
  const blueprint = (req.body?.blueprint || null) as ServerBlueprintInput | null;
  const referenceText = safeStr(req.body?.referenceText, 6000);
  const isFullBoardModel = paperMode === 'full_board_model';

  if (!subjectId || !subjectName) {
    return res.status(400).json({ error: 'कृपया विषय चुनें।' });
  }

  // Strictly block Full Board Model Paper when no verified official Blueprint exists!
  if (
    isFullBoardModel &&
    (!blueprint ||
      blueprint.status !== 'verified' ||
      !Array.isArray(blueprint.sections) ||
      blueprint.sections.length === 0)
  ) {
    return res.status(400).json({
      error:
        'इस विषय का सत्यापित आधिकारिक RBSE 2026–27 Blueprint उपलब्ध नहीं है। कृपया पहले Admin Blueprint Manager में आधिकारिक PDF अपलोड और सत्यापित करें। हम बिना आधिकारिक Blueprint के मनगढ़ंत बोर्ड मॉडल पेपर नहीं बनाते।',
      code: 'BLUEPRINT_REQUIRED',
    });
  }

  // Build explicit section spec blueprint
  let targetSections: ServerSectionSpec[];
  let durationMinutes: number;
  let durationLabel: string;
  let targetInstructions: string[];

  if (isFullBoardModel && blueprint && Array.isArray(blueprint.sections)) {
    targetSections = blueprint.sections.map((s) => ({
      code: safeStr(s.code, 20) || 'A',
      title: safeStr(s.title, 120) || 'Section',
      questionType: safeStr(s.questionType, 30) || 'short',
      questionCount: Math.max(1, Math.min(30, Number(s.questionCount) || 1)),
      marksPerQuestion: Math.max(0.5, Number(s.marksPerQuestion) || 1),
      totalMarks: Math.max(0.5, Number(s.totalMarks) || 1),
      internalChoiceCount: Math.max(0, Number(s.internalChoiceCount) || 0),
      isCaseBased: Boolean(s.isCaseBased || s.questionType === 'case_based'),
      instructions: safeStr(s.instructions, 300),
    }));
    durationMinutes = Math.max(30, Math.min(300, Number(blueprint.durationMinutes) || 195));
    durationLabel =
      safeStr(blueprint.durationLabel, 60) ||
      (medium === 'en' ? `${Math.floor(durationMinutes / 60)} hr ${durationMinutes % 60} min` : `${Math.floor(durationMinutes / 60)} घंटे ${durationMinutes % 60} मिनट`);
    targetInstructions =
      Array.isArray(blueprint.generalInstructions) && blueprint.generalInstructions.length > 0
        ? blueprint.generalInstructions.slice(0, 15).map((i) => safeStr(i, 300)).filter(Boolean)
        : medium === 'en'
          ? [
              'All questions are compulsory unless internal choice is provided.',
              'Write question numbers clearly in your answer sheet.',
              'Marks allotted to each question are indicated beside it.',
            ]
          : [
              'सभी प्रश्न अनिवार्य हैं, जहाँ आंतरिक विकल्प (अथवा) दिया गया है वहाँ केवल एक प्रश्न हल करें।',
              'उत्तर पुस्तिका में प्रश्न संख्या स्पष्ट रूप से लिखें।',
              'प्रत्येक प्रश्न के अंक उसके सामने दर्शाए गए हैं।',
            ];
  } else {
    // Non-board practice modes clearly labeled as practice papers (not claiming official board pattern)
    const isEn = medium === 'en';
    const modePresets: Record<string, { duration: number; sections: ServerSectionSpec[] }> = {
      mcq_paper: {
        duration: 30,
        sections: [
          {
            code: isEn ? 'Section A' : 'खण्ड - अ',
            title: isEn ? 'Multiple Choice Questions' : 'बहुविकल्पीय प्रश्न (MCQ)',
            questionType: 'mcq',
            questionCount: 15,
            marksPerQuestion: 1,
            totalMarks: 15,
            internalChoiceCount: 0,
            isCaseBased: false,
          },
        ],
      },
      case_based: {
        duration: 45,
        sections: [
          {
            code: isEn ? 'Section A' : 'खण्ड - अ',
            title: isEn ? 'Case-Based / Source-Based Questions' : 'केस-आधारित / गद्यांश आधारित प्रश्न',
            questionType: 'case_based',
            questionCount: 4,
            marksPerQuestion: 4,
            totalMarks: 16,
            internalChoiceCount: 1,
            isCaseBased: true,
          },
        ],
      },
      chapter_wise: {
        duration: 45,
        sections: [
          {
            code: isEn ? 'Section A' : 'खण्ड - अ',
            title: isEn ? 'Objective (MCQ)' : 'वस्तुनिष्ठ (MCQ)',
            questionType: 'mcq',
            questionCount: 5,
            marksPerQuestion: 1,
            totalMarks: 5,
            internalChoiceCount: 0,
            isCaseBased: false,
          },
          {
            code: isEn ? 'Section B' : 'खण्ड - ब',
            title: isEn ? 'Very Short & Short Answer' : 'अतिलघूत्तरात्मक एवं लघूत्तरात्मक प्रश्न',
            questionType: 'short',
            questionCount: 4,
            marksPerQuestion: 2,
            totalMarks: 8,
            internalChoiceCount: 0,
            isCaseBased: false,
          },
          {
            code: isEn ? 'Section C' : 'खण्ड - स',
            title: isEn ? 'Long Answer' : 'दीर्घ उत्तरीय प्रश्न',
            questionType: 'long',
            questionCount: 1,
            marksPerQuestion: 4,
            totalMarks: 4,
            internalChoiceCount: 1,
            isCaseBased: false,
          },
        ],
      },
      unit_wise: {
        duration: 60,
        sections: [
          {
            code: isEn ? 'Section A' : 'खण्ड - अ',
            title: isEn ? 'Objective (MCQ)' : 'वस्तुनिष्ठ (MCQ)',
            questionType: 'mcq',
            questionCount: 6,
            marksPerQuestion: 1,
            totalMarks: 6,
            internalChoiceCount: 0,
            isCaseBased: false,
          },
          {
            code: isEn ? 'Section B' : 'खण्ड - ब',
            title: isEn ? 'Short Answer Questions' : 'लघूत्तरात्मक प्रश्न',
            questionType: 'short',
            questionCount: 5,
            marksPerQuestion: 2,
            totalMarks: 10,
            internalChoiceCount: 0,
            isCaseBased: false,
          },
          {
            code: isEn ? 'Section C' : 'खण्ड - स',
            title: isEn ? 'Analytical / Long Answer' : 'विश्लेषणात्मक / दीर्घ उत्तरीय प्रश्न',
            questionType: 'long',
            questionCount: 2,
            marksPerQuestion: 4,
            totalMarks: 8,
            internalChoiceCount: 1,
            isCaseBased: false,
          },
        ],
      },
      important_practice: {
        duration: 60,
        sections: [
          {
            code: isEn ? 'Section A' : 'खण्ड - अ',
            title: isEn ? 'Important MCQs' : 'महत्वपूर्ण बहुविकल्पीय प्रश्न',
            questionType: 'mcq',
            questionCount: 5,
            marksPerQuestion: 1,
            totalMarks: 5,
            internalChoiceCount: 0,
            isCaseBased: false,
          },
          {
            code: isEn ? 'Section B' : 'खण्ड - ब',
            title: isEn ? 'Short Answer Practice' : 'लघूत्तरात्मक अभ्यास प्रश्न',
            questionType: 'short',
            questionCount: 4,
            marksPerQuestion: 2,
            totalMarks: 8,
            internalChoiceCount: 0,
            isCaseBased: false,
          },
          {
            code: isEn ? 'Section C' : 'खण्ड - स',
            title: isEn ? 'High-Value Long Questions' : 'दीर्घ उत्तरीय अभ्यास प्रश्न',
            questionType: 'long',
            questionCount: 2,
            marksPerQuestion: 4,
            totalMarks: 8,
            internalChoiceCount: 1,
            isCaseBased: false,
          },
        ],
      },
      full_syllabus_practice: {
        duration: 90,
        sections: [
          {
            code: isEn ? 'Section A' : 'खण्ड - अ',
            title: isEn ? 'Objective (MCQ)' : 'वस्तुनिष्ठ (MCQ)',
            questionType: 'mcq',
            questionCount: 8,
            marksPerQuestion: 1,
            totalMarks: 8,
            internalChoiceCount: 0,
            isCaseBased: false,
          },
          {
            code: isEn ? 'Section B' : 'खण्ड - ब',
            title: isEn ? 'Very Short & Short Answer' : 'अतिलघूत्तरात्मक एवं लघूत्तरात्मक प्रश्न',
            questionType: 'short',
            questionCount: 6,
            marksPerQuestion: 2,
            totalMarks: 12,
            internalChoiceCount: 0,
            isCaseBased: false,
          },
          {
            code: isEn ? 'Section C' : 'खण्ड - स',
            title: isEn ? 'Case-Based / Application' : 'केस-आधारित / अनुप्रयोग प्रश्न',
            questionType: 'case_based',
            questionCount: 1,
            marksPerQuestion: 4,
            totalMarks: 4,
            internalChoiceCount: 0,
            isCaseBased: true,
          },
          {
            code: isEn ? 'Section D' : 'खण्ड - द',
            title: isEn ? 'Long Answer Questions' : 'दीर्घ उत्तरीय प्रश्न',
            questionType: 'long',
            questionCount: 2,
            marksPerQuestion: 5,
            totalMarks: 10,
            internalChoiceCount: 2,
            isCaseBased: false,
          },
        ],
      },
    };

    const chosen = modePresets[paperMode] || modePresets.chapter_wise;
    targetSections = chosen.sections;
    durationMinutes = chosen.duration;
    durationLabel = isEn ? `${durationMinutes} Minutes` : `${durationMinutes} मिनट`;
    targetInstructions = isEn
      ? [
          'This is a practice question paper aligned with RBSE Class 10 syllabus.',
          'Answer all questions clearly; attempt only one option where OR choice is given.',
          'Marks for each question are displayed beside it.',
        ]
      : [
          'यह RBSE कक्षा 10 पाठ्यक्रम पर आधारित अभ्यास प्रश्न-पत्र है।',
          'सभी प्रश्नों के उत्तर स्पष्ट रूप से लिखें; जहाँ अथवा विकल्प दिया गया हो वहाँ केवल एक हल करें।',
          'प्रत्येक प्रश्न के अंक सामने अंकित हैं।',
        ];
  }

  const blueprintSpecSummary = targetSections
    .map(
      (s, idx) =>
        `${idx + 1}. code="${s.code}", title="${s.title}", type="${s.questionType}", count=${s.questionCount}, marksEach=${s.marksPerQuestion}, totalMarks=${s.totalMarks}, internalChoiceCount=${s.internalChoiceCount}, isCaseBased=${s.isCaseBased}`
    )
    .join('\n');

  const chapterWeightText =
    isFullBoardModel && blueprint?.chapterWeightage?.length
      ? blueprint.chapterWeightage
          .map((c) => `- ${c.chapterName}: ${c.marks} अंक${c.questionCount ? ` (${c.questionCount} प्रश्न)` : ''}`)
          .join('\n')
      : selectedChapters.length > 0
        ? selectedChapters.join(', ')
        : 'संपूर्ण पाठ्यक्रम (Full Syllabus)';

  const languageDirective =
    medium === 'en'
      ? 'Write the ENTIRE question paper, instructions, options, case passages, and answer key in clear, formal English (except Hindi/Sanskrit subject literature quotes where needed).'
      : 'संपूर्ण प्रश्न-पत्र, निर्देश, विकल्प, केस गद्यांश और उत्तर कुंजी शुद्ध, सरल एवं औपचारिक हिंदी (देवनागरी) में लिखें (अंग्रेज़ी विषय के लिए प्रश्न अंग्रेज़ी में और व्याख्या सरल हिंदी में दें)।';

  const systemInstruction = `आप RBSE कक्षा 10 (${session}) प्रश्न-पत्र निर्माता एवं परीक्षक हैं।
${languageDirective}
अति-महत्वपूर्ण नियम:
1. नीचे दिए गए प्रत्येक खण्ड की सटीक संख्या (count), सटीक प्रति-प्रश्न अंक (marksEach), आंतरिक विकल्प संख्या (internalChoiceCount), और केस-आधारित आवश्यकता (isCaseBased) का 100% अक्षरशः पालन करें।
2. प्रश्नों में कोई दोहराव न रखें और कोई भी प्रश्न कक्षा 10 RBSE पाठ्यक्रम के बाहर न पूछें।
3. कभी भी यह दावा न करें कि यह प्रश्न वार्षिक परीक्षा में निश्चित रूप से आएँगे।
4. प्रत्येक MCQ प्रश्न में ठीक 4 विकल्प (options) दें और answerKey में correctOptionIndex (0-3) सटीक दें।
5. जहाँ internalChoiceCount > 0 हो, उस खण्ड के उतने प्रश्नों में "orAlternative" अवश्य दें।
6. जहाँ isCaseBased == true हो, वहाँ "casePassage" में सार्थक संदर्भ/गद्यांश/डेटा अवश्य दें।
7. प्रत्येक प्रश्न के लिए answerKey में एक सटीक प्रविष्टि दें: सही उत्तर, विस्तृत हल (गणित/विज्ञान के लिए चरणबद्ध गणना), markingPoints और alternativeAcceptable (जहाँ उपयुक्त हो)।
8. गणितीय प्रतीकों को साफ़ Unicode रूप में लिखें (जैसे x², √, Ω, Δ, θ, →, π, ≤, ≥)।`;

  const promptText = `विषय: ${subjectName}${subjectCode ? ` (कोड: ${subjectCode})` : ''}
सत्र: ${session}
पेपर मोड: ${paperMode}
कठिनाई स्तर: ${difficultyLevel}
अध्याय/भार विवरण:
${chapterWeightText}

अनिवार्य खण्ड संरचना (सटीक पालन करें):
${blueprintSpecSummary}

${referenceText ? `संदर्भ अध्ययन सामग्री / आधिकारिक मॉडल पेपर अंश:\n${referenceText}\n` : ''}
अब पूरा प्रश्न-पत्र (sections) और अलग उत्तर कुंजी (answerKey) JSON में बनाएँ।`;

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        input: promptText,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              sections: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    code: { type: 'string' },
                    title: { type: 'string' },
                    instructions: { type: 'string' },
                    questions: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          type: { type: 'string' },
                          question: { type: 'string' },
                          options: { type: 'array', items: { type: 'string' } },
                          orAlternative: { type: 'string' },
                          casePassage: { type: 'string' },
                          marks: { type: 'number' },
                          chapter: { type: 'string' },
                          competency: { type: 'string' },
                          difficulty: { type: 'string' },
                          diagramHint: { type: 'string' },
                        },
                        required: ['type', 'question', 'marks', 'chapter', 'difficulty'],
                      },
                    },
                  },
                  required: ['code', 'title', 'questions'],
                },
              },
              answerKey: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    questionIndex: { type: 'integer' },
                    correctOptionIndex: { type: 'integer' },
                    correctAnswer: { type: 'string' },
                    detailedSolution: { type: 'string' },
                    markingPoints: { type: 'array', items: { type: 'string' } },
                    alternativeAcceptable: { type: 'string' },
                  },
                  required: ['questionIndex', 'correctAnswer', 'detailedSolution', 'markingPoints'],
                },
              },
            },
            required: ['title', 'sections', 'answerKey'],
          },
        },
      })
    );

    const parsed = safeJsonParse<{
      title?: string;
      sections?: Array<{
        code?: string;
        title?: string;
        instructions?: string;
        questions?: Array<{
          type?: string;
          question?: string;
          options?: string[];
          orAlternative?: string;
          casePassage?: string;
          marks?: number;
          chapter?: string;
          competency?: string;
          difficulty?: string;
          diagramHint?: string;
        }>;
      }>;
      answerKey?: Array<{
        questionIndex?: number;
        correctOptionIndex?: number;
        correctAnswer?: string;
        detailedSolution?: string;
        markingPoints?: string[];
        alternativeAcceptable?: string;
      }>;
    }>(interaction.output_text, { title: '', sections: [], answerKey: [] });

    // Normalize numbering & link questions deterministically without silently altering marks
    let qCounter = 0;
    const normalizedSections: ServerPaperSection[] = (parsed.sections || []).map((sec, sIdx) => {
      const spec = targetSections[sIdx];
      const code = safeStr(sec.code, 20) || spec?.code || `S${sIdx + 1}`;
      const qs: ServerQuestion[] = (sec.questions || []).map((q) => {
        qCounter += 1;
        const diffRaw = (q.difficulty || '').toLowerCase();
        const difficulty: 'easy' | 'medium' | 'hard' =
          diffRaw === 'easy' || diffRaw === 'आसान'
            ? 'easy'
            : diffRaw === 'hard' || diffRaw === 'कठिन'
              ? 'hard'
              : 'medium';
        return {
          id: `q-${qCounter}`,
          number: qCounter,
          sectionCode: code,
          type: safeStr(q.type, 30) || spec?.questionType || 'short',
          question: safeStr(q.question, 1500),
          options: Array.isArray(q.options) ? q.options.slice(0, 4).map((o) => safeStr(o, 250)) : undefined,
          orAlternative: safeStr(q.orAlternative, 1500) || undefined,
          casePassage: safeStr(q.casePassage, 2000) || undefined,
          marks: Number(q.marks) || 0,
          chapter: safeStr(q.chapter, 160) || selectedChapters[0] || subjectName,
          competency: safeStr(q.competency, 60) || undefined,
          difficulty,
          diagramHint: safeStr(q.diagramHint, 250) || undefined,
        };
      });
      const computedSecMarks = qs.reduce((acc, q) => acc + (Number(q.marks) || 0), 0);
      return {
        code,
        title: safeStr(sec.title, 120) || spec?.title || code,
        instructions: safeStr(sec.instructions, 300) || spec?.instructions || undefined,
        totalMarks: computedSecMarks,
        questions: qs,
      };
    });

    const flatQuestions = normalizedSections.flatMap((s) => s.questions);
    const rawKeys = Array.isArray(parsed.answerKey) ? parsed.answerKey : [];
    const normalizedAnswerKey = flatQuestions.map((q, idx) => {
      const matchedKey =
        rawKeys.find((k) => Number(k.questionIndex) === idx + 1) || rawKeys[idx] || null;
      const optIdx =
        matchedKey && typeof matchedKey.correctOptionIndex === 'number'
          ? Math.max(0, Math.min(3, Math.round(matchedKey.correctOptionIndex)))
          : undefined;
      return {
        questionId: q.id,
        questionNumber: q.number,
        correctOptionIndex: q.type === 'mcq' ? optIdx : undefined,
        correctAnswer: safeStr(matchedKey?.correctAnswer, 1000) || '',
        detailedSolution: safeStr(matchedKey?.detailedSolution, 2500) || '',
        markingPoints: Array.isArray(matchedKey?.markingPoints)
          ? matchedKey.markingPoints.slice(0, 8).map((p) => safeStr(p, 250))
          : [],
        alternativeAcceptable: safeStr(matchedKey?.alternativeAcceptable, 400) || undefined,
        marks: q.marks,
        sourceType: 'ai_suggested' as const,
      };
    });

    const validation = validateBlueprintPaperOnServer(
      normalizedSections,
      blueprint,
      isFullBoardModel,
      durationMinutes,
      targetInstructions
    );

    const totalMarks = validation.computedTotalMarks;
    return res.json({
      paper: {
        title:
          safeStr(parsed.title, 200) ||
          (medium === 'en'
            ? `RBSE Class 10 ${subjectName} (${session}) ${isFullBoardModel ? 'Model Paper' : 'Practice Paper'}`
            : `RBSE कक्षा 10 ${subjectName} (${session}) ${isFullBoardModel ? 'मॉडल पेपर' : 'अभ्यास पेपर'}`),
        paperMode,
        session,
        classLevel: '10',
        subjectId,
        subjectName,
        subjectCode: subjectCode || safeStr(blueprint?.subjectCode, 20) || '',
        medium,
        difficultyLevel,
        selectedChapters,
        durationMinutes,
        durationLabel,
        totalMarks,
        generalInstructions: targetInstructions,
        sections: normalizedSections,
        answerKey: normalizedAnswerKey,
        blueprintId: blueprint?.id || null,
        sourceDocumentName:
          safeStr(blueprint?.fileName, 200) ||
          (medium === 'en' ? 'RBSE Practice Syllabus Mode' : 'RBSE अभ्यास पाठ्यक्रम मोड'),
        sourceVerificationStatus:
          blueprint?.status === 'verified' ? 'verified' : blueprint?.status === 'draft' ? 'draft' : 'missing',
        sourceLastUpdated:
          safeStr(blueprint?.updatedAtStr, 40) || new Date().toISOString().slice(0, 10),
        validation,
        disclaimer:
          'यह आधिकारिक RBSE Blueprint पर आधारित अभ्यास मॉडल पेपर है। वास्तविक वार्षिक परीक्षा का प्रश्न-पत्र इससे भिन्न हो सकता है।',
        createdAtStr: new Date().toISOString(),
      },
    });
  } catch (err) {
    return sendAiError(res, err, 'Blueprint आधारित प्रश्न-पत्र तैयार करने में समस्या आई।');
  }
});

// 7c. Regenerate Detailed Answer Key & AI-Suggested Marking Scheme
app.post('/api/ai/regenerate-answer-key', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'उत्तर कुंजी जनरेटर अभी उपलब्ध नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY कॉन्फ़िगर करें।',
    });
  }

  const subjectName = safeStr(req.body?.subjectName, 80);
  const medium: 'hi' | 'en' = req.body?.medium === 'en' ? 'en' : 'hi';
  const questions = Array.isArray(req.body?.questions) ? req.body.questions.slice(0, 60) : [];

  if (!questions.length) {
    return res.status(400).json({ error: 'उत्तर कुंजी बनाने के लिए प्रश्न सूची आवश्यक है।' });
  }

  const listText = questions
    .map(
      (q: { number?: number; type?: string; question?: string; options?: string[]; marks?: number }, i: number) =>
        `Q${q.number || i + 1} [${q.marks || 1} marks, ${q.type || 'short'}]: ${safeStr(q.question, 600)}${
          Array.isArray(q.options) && q.options.length > 0 ? `\nOptions: ${q.options.join(' | ')}` : ''
        }`
    )
    .join('\n\n');

  try {
    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `आप RBSE कक्षा 10 के वरिष्ठ परीक्षक हैं। प्रत्येक प्रश्न के लिए स्पष्ट, सटीक उत्तर कुंजी और अंक विभाजन (marking points) तैयार करें। भाषा: ${
          medium === 'en' ? 'English' : 'सरल और शुद्ध हिंदी (देवनागरी)'
        }। स्पष्ट रहे कि यह AI-सहायता प्राप्त सुझावित उत्तर कुंजी है, आधिकारिक बोर्ड उत्तर कुंजी नहीं।`,
        input: `विषय: ${subjectName}\n\nप्रश्न सूची:\n${listText}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answerKey: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    questionNumber: { type: 'integer' },
                    correctOptionIndex: { type: 'integer' },
                    correctAnswer: { type: 'string' },
                    detailedSolution: { type: 'string' },
                    markingPoints: { type: 'array', items: { type: 'string' } },
                    alternativeAcceptable: { type: 'string' },
                  },
                  required: ['questionNumber', 'correctAnswer', 'detailedSolution', 'markingPoints'],
                },
              },
            },
            required: ['answerKey'],
          },
        },
      })
    );

    const parsed = safeJsonParse<{ answerKey?: unknown[] }>(interaction.output_text, { answerKey: [] });
    return res.json({ answerKey: Array.isArray(parsed.answerKey) ? parsed.answerKey : [] });
  } catch (err) {
    return sendAiError(res, err, 'उत्तर कुंजी पुनः तैयार करने में समस्या आई।');
  }
});

// Mount PWA metadata endpoints before Vite/SPA fallback with strict MIME types & cache rules
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const staticRoot = isProd
    ? path.resolve(process.cwd(), 'dist')
    : path.resolve(process.cwd(), 'public');

  app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
    const filePath = path.join(staticRoot, 'manifest.webmanifest');
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'manifest.webmanifest not found' });
    }
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    return res.sendFile(filePath);
  });

  app.get('/sw.js', (_req: Request, res: Response) => {
    const filePath = path.join(staticRoot, 'sw.js');
    if (!fs.existsSync(filePath)) {
      return res.status(404).type('application/javascript').send('// sw.js not found');
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.sendFile(filePath);
  });

  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const filePath = path.join(staticRoot, '.well-known', 'assetlinks.json');
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        error: 'assetlinks.json not configured yet. Add it after PWABuilder/Play App Signing.',
      });
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.sendFile(filePath);
  });

  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send('User-agent: *\nAllow: /\n');
  });

  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    // With HMR disabled in proxy environments, provide a WebSocket-free /@vite/client stub
    // preserving style injection and hot context APIs without opening failing WebSocket connections.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url) return url;
  const sep = url.includes('?') ? '&' : '?';
  return url + sep + queryToInject;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          return res.status(404).json({ error: 'API मार्ग नहीं मिला।' });
        }
        return res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RBSE 90+ AI Board Master server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
