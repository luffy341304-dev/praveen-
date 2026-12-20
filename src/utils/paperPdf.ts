import type { GeneratedPaperRecord } from '../types';

function esc(s: string | undefined | null): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildQuestionPaperHtml(paper: GeneratedPaperRecord): string {
  const isEn = paper.medium === 'en';
  const orLabel = isEn ? 'OR' : 'अथवा';
  const marksLabel = isEn ? 'Marks' : 'अंक';

  const sectionsHtml = paper.sections
    .map((sec) => {
      const qsHtml = sec.questions
        .map((q) => {
          const optsHtml =
            q.options && q.options.length > 0
              ? `<div class="opts">${q.options
                  .map((o, i) => `<div class="opt">(${String.fromCharCode(65 + i)}) ${esc(o)}</div>`)
                  .join('')}</div>`
              : '';
          const passageHtml = q.casePassage
            ? `<div class="passage"><strong>${isEn ? 'Case / Source Passage:' : 'संदर्भ / गद्यांश:'}</strong><br/>${esc(q.casePassage)}</div>`
            : '';
          const diagramHtml = q.diagramHint
            ? `<div class="diagram-note">[${isEn ? 'Diagram Hint' : 'चित्र संकेत'}: ${esc(q.diagramHint)}]</div>`
            : '';
          const orHtml = q.orAlternative
            ? `<div class="or-divider">${orLabel}</div><div class="q-alt">${esc(q.orAlternative)}</div>`
            : '';

          return `<div class="q-block">
            <div class="q-row">
              <div class="q-text"><strong>${q.number}.</strong> ${passageHtml}${esc(q.question)}</div>
              <div class="q-marks">${q.marks}</div>
            </div>
            ${optsHtml}
            ${diagramHtml}
            ${orHtml}
          </div>`;
        })
        .join('');

      return `<section class="paper-sec">
        <div class="sec-head">
          <span>${esc(sec.code)} — ${esc(sec.title)}</span>
          <span>(${sec.totalMarks} ${marksLabel})</span>
        </div>
        ${sec.instructions ? `<p class="sec-inst">${esc(sec.instructions)}</p>` : ''}
        ${qsHtml}
      </section>`;
    })
    .join('');

  return `<div class="page-block">
    <header class="board-header">
      <div class="board-top">${isEn ? 'PRACTICE EXAMINATION PAPER · RBSE PATTERN' : 'अभ्यास परीक्षा प्रश्न-पत्र · राजस्थान माध्यमिक शिक्षा बोर्ड (RBSE)'}</div>
      <h1>${isEn ? 'BOARD OF SECONDARY EDUCATION RAJASTHAN' : 'माध्यमिक शिक्षा बोर्ड, राजस्थान'}</h1>
      <h2>${esc(paper.title)}</h2>
      <div class="meta-grid">
        <div><strong>${isEn ? 'Class' : 'कक्षा'}:</strong> 10</div>
        <div><strong>${isEn ? 'Subject' : 'विषय'}:</strong> ${esc(paper.subjectName)}${paper.subjectCode ? ` (${esc(paper.subjectCode)})` : ''}</div>
        <div><strong>${isEn ? 'Session' : 'सत्र'}:</strong> ${esc(paper.session)}</div>
        <div><strong>${isEn ? 'Medium' : 'माध्यम'}:</strong> ${isEn ? 'English' : 'हिंदी'}</div>
        <div><strong>${isEn ? 'Time Allowed' : 'समय'}:</strong> ${esc(paper.durationLabel)}</div>
        <div><strong>${isEn ? 'Max Marks' : 'पूर्णांक'}:</strong> ${paper.totalMarks}</div>
      </div>
      <div class="source-strip">
        ${isEn ? 'Source' : 'स्रोत'}: ${esc(paper.sourceDocumentName)} ·
        ${isEn ? 'Verification' : 'सत्यापन'}: ${paper.sourceVerificationStatus === 'verified' ? (isEn ? 'Verified Official Blueprint' : 'सत्यापित आधिकारिक Blueprint') : (isEn ? 'Practice Mode' : 'अभ्यास मोड')} ·
        ${isEn ? 'Updated' : 'अद्यतन'}: ${esc(paper.sourceLastUpdated)}
      </div>
    </header>

    <div class="instructions">
      <h3>${isEn ? 'General Instructions:' : 'परीक्षार्थियों के लिए सामान्य निर्देश:'}</h3>
      <ol>
        ${paper.generalInstructions.map((i) => `<li>${esc(i)}</li>`).join('')}
      </ol>
    </div>

    ${sectionsHtml}

    <div class="disclaimer">
      ${esc(paper.disclaimer)}
    </div>
  </div>`;
}

function buildAnswerKeyHtml(paper: GeneratedPaperRecord): string {
  const isEn = paper.medium === 'en';
  const rows = paper.answerKey
    .map((ak) => {
      const optLetter =
        typeof ak.correctOptionIndex === 'number'
          ? ` (${String.fromCharCode(65 + ak.correctOptionIndex)})`
          : '';
      const points =
        ak.markingPoints && ak.markingPoints.length > 0
          ? `<ul class="mp">${ak.markingPoints.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`
          : '';
      const alt = ak.alternativeAcceptable
        ? `<div class="alt"><strong>${isEn ? 'Alternative Acceptable Answer:' : 'वैकल्पिक स्वीकार्य उत्तर:'}</strong> ${esc(ak.alternativeAcceptable)}</div>`
        : '';
      return `<div class="ak-item">
        <div class="ak-head">
          <strong>${isEn ? 'Question' : 'प्रश्न'} ${ak.questionNumber}</strong>
          <span>${ak.marks} ${isEn ? 'Marks' : 'अंक'} · ${ak.sourceType === 'official_reference' ? (isEn ? 'Official Scheme' : 'आधिकारिक संदर्भ') : (isEn ? 'AI-Suggested Marking' : 'AI-सुझावित अंक विभाजन')}</span>
        </div>
        <div class="ak-ans"><strong>${isEn ? 'Answer:' : 'सही उत्तर:'}</strong>${optLetter} ${esc(ak.correctAnswer)}</div>
        <div class="ak-sol"><strong>${isEn ? 'Solution / Explanation:' : 'विस्तृत हल / व्याख्या:'}</strong> ${esc(ak.detailedSolution).replace(/\n/g, '<br/>')}</div>
        ${points ? `<div class="ak-mp"><strong>${isEn ? 'Key Marking Points:' : 'मुख्य अंक बिंदु:'}</strong>${points}</div>` : ''}
        ${alt}
      </div>`;
    })
    .join('');

  return `<div class="page-block answer-section">
    <header class="board-header ak-header">
      <div class="board-top">${isEn ? 'SEPARATE ANSWER KEY & SUGGESTED MARKING SCHEME' : 'अलग उत्तर कुंजी एवं सुझावित अंक विभाजन'}</div>
      <h2>${esc(paper.title)}</h2>
      <p class="ak-notice">${
        isEn
          ? 'Note: Marking points below are AI-generated practice suggestions and are separate from official RBSE marking schemes.'
          : 'नोट: नीचे दिए गए अंक विभाजन बिंदु AI-सहायता प्राप्त अभ्यास सुझाव हैं; ये आधिकारिक RBSE उत्तर कुंजी से भिन्न हो सकते हैं।'
      }</p>
    </header>
    ${rows}
    <div class="disclaimer">${esc(paper.disclaimer)}</div>
  </div>`;
}

function openPrintDocument(title: string, lang: 'hi' | 'en', bodyHtml: string) {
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
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 12mm 16mm 12mm;
      @bottom-right {
        content: "Page " counter(page) " / " counter(pages);
        font-size: 9.5px;
        color: #64748b;
      }
    }
    * { box-sizing: border-box; }
    body {
      font-family: "Noto Sans Devanagari", "Plus Jakarta Sans", system-ui, sans-serif;
      color: #0f172a;
      font-size: 12.5px;
      line-height: 1.65;
      margin: 0;
      padding: 4px;
      background: #fff;
    }
    .board-header {
      border: 2px solid #1e3a8a;
      border-radius: 6px;
      padding: 12px 14px;
      text-align: center;
      margin-bottom: 12px;
      break-inside: avoid;
    }
    .ak-header { border-color: #4f46e5; }
    .board-top { font-size: 10px; font-weight: 700; color: #334155; letter-spacing: 0.05em; }
    .board-header h1 { font-size: 17px; margin: 3px 0; color: #1e3a8a; }
    .board-header h2 { font-size: 14px; margin: 2px 0 8px; color: #0f172a; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px 10px;
      font-size: 11.5px;
      text-align: left;
      border-top: 1px solid #cbd5e1;
      padding-top: 8px;
    }
    .source-strip {
      margin-top: 8px;
      font-size: 10px;
      color: #475569;
      background: #f1f5f9;
      padding: 4px 8px;
      border-radius: 4px;
    }
    .instructions {
      border: 1px solid #cbd5e1;
      border-radius: 5px;
      padding: 8px 12px;
      margin-bottom: 14px;
      font-size: 11.5px;
      break-inside: avoid;
    }
    .instructions h3 { font-size: 12px; margin: 0 0 4px; }
    .instructions ol { margin: 0; padding-left: 18px; }
    .paper-sec { margin-bottom: 14px; }
    .sec-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #eef2ff;
      border-left: 4px solid #1e3a8a;
      padding: 5px 10px;
      font-weight: 700;
      font-size: 12.5px;
      margin: 12px 0 8px;
      break-after: avoid;
    }
    .sec-inst { font-size: 11px; color: #475569; margin: 0 0 6px 2px; font-style: italic; }
    .q-block { margin-bottom: 10px; padding-bottom: 6px; border-bottom: 1px dashed #e2e8f0; break-inside: avoid; }
    .q-row { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
    .q-text { flex: 1; }
    .q-marks { font-weight: 700; min-width: 34px; text-align: right; color: #1e3a8a; white-space: nowrap; }
    .opts { display: grid; grid-template-columns: repeat(2, 1fr); gap: 3px 16px; margin: 5px 0 2px 18px; font-size: 12px; }
    .passage { background: #f8fafc; border: 1px solid #cbd5e1; padding: 6px 9px; border-radius: 4px; margin: 4px 0 6px; font-size: 11.5px; }
    .diagram-note { font-size: 11px; color: #475569; margin: 4px 0 0 18px; font-style: italic; }
    .or-divider { text-align: center; font-weight: 700; font-size: 11px; color: #475569; margin: 5px 0; }
    .q-alt { margin-left: 16px; }
    .answer-section { page-break-before: always; break-before: page; }
    .ak-notice { font-size: 10.5px; color: #4f46e5; margin: 4px 0 0; }
    .ak-item { border: 1px solid #e2e8f0; border-radius: 5px; padding: 8px 10px; margin-bottom: 9px; break-inside: avoid; }
    .ak-head { display: flex; justify-content: space-between; font-size: 11.5px; color: #1e3a8a; border-bottom: 1px solid #f1f5f9; padding-bottom: 3px; margin-bottom: 5px; }
    .ak-ans, .ak-sol, .ak-mp, .alt { margin-top: 4px; font-size: 11.8px; }
    .mp { margin: 3px 0 0; padding-left: 18px; }
    .disclaimer {
      margin-top: 16px;
      padding: 8px 10px;
      border-top: 2px solid #cbd5e1;
      font-size: 10.5px;
      color: #475569;
      text-align: center;
      break-inside: avoid;
    }
  </style>
</head>
<body>${bodyHtml}</body>
</html>`);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (iframe.parentNode) document.body.removeChild(iframe);
    }, 1800);
  }, 550);
}

export function downloadQuestionPaperPdf(paper: GeneratedPaperRecord) {
  openPrintDocument(`${paper.title} - Question Paper`, paper.medium, buildQuestionPaperHtml(paper));
}

export function downloadAnswerKeyPdf(paper: GeneratedPaperRecord) {
  openPrintDocument(`${paper.title} - Answer Key`, paper.medium, buildAnswerKeyHtml(paper));
}

export function downloadBothPdfs(paper: GeneratedPaperRecord) {
  openPrintDocument(
    `${paper.title} - Paper & Answer Key`,
    paper.medium,
    `${buildQuestionPaperHtml(paper)}${buildAnswerKeyHtml(paper)}`
  );
}

export function printPaper(paper: GeneratedPaperRecord) {
  downloadQuestionPaperPdf(paper);
}
