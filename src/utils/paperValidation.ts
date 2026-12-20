import type {
  GeneratedPaperRecord,
  OfficialBlueprintRecord,
  PaperValidationResult,
  ValidationCheckItem,
} from '../types';

export function validatePaperAgainstBlueprint(
  paper: Pick<
    GeneratedPaperRecord,
    'sections' | 'durationMinutes' | 'generalInstructions' | 'paperMode'
  >,
  blueprint: OfficialBlueprintRecord | null
): PaperValidationResult {
  const sections = paper.sections || [];
  const allQuestions = sections.flatMap((s) => s.questions || []);
  const computedQuestionCount = allQuestions.length;
  const computedTotalMarks = allQuestions.reduce((acc, q) => acc + (Number(q.marks) || 0), 0);
  const isFullBoardModel = paper.paperMode === 'full_board_model';
  const checks: ValidationCheckItem[] = [];

  if (!isFullBoardModel || !blueprint) {
    const uniqueTexts = new Set(allQuestions.map((q) => q.question.trim().toLowerCase()));
    const sectionSumsOk = sections.every((s) => {
      const qSum = s.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0);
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
        detail: `कुल ${computedQuestionCount} प्रश्न`,
        required: true,
      },
      {
        id: 'no_duplicates',
        label: 'दोहराव रहित प्रश्न (No Duplicates)',
        passed: uniqueTexts.size === computedQuestionCount,
        detail:
          uniqueTexts.size === computedQuestionCount
            ? 'कोई दोहराव नहीं मिला'
            : `${computedQuestionCount - uniqueTexts.size} समान प्रश्न मिले`,
        required: false,
      },
      {
        id: 'duration_instructions',
        label: 'समय अवधि व निर्देश (Duration & Instructions)',
        passed: paper.durationMinutes > 0 && paper.generalInstructions.length > 0,
        detail: `${paper.durationMinutes} मिनट · ${paper.generalInstructions.length} निर्देश`,
        required: true,
      }
    );

    const compliant = checks.filter((c) => c.required).every((c) => c.passed);
    return {
      compliant,
      checks,
      summary: compliant
        ? `अभ्यास पेपर मानकों के अनुरूप है (${computedQuestionCount} प्रश्न, ${computedTotalMarks} अंक)।`
        : 'अभ्यास पेपर के कुछ अनिवार्य मानक पूरे नहीं हुए।',
      computedTotalMarks,
      expectedTotalMarks: null,
      computedQuestionCount,
      expectedQuestionCount: null,
    };
  }

  const bpSections = blueprint.sections || [];
  const expectedTotalMarks =
    Number(blueprint.totalTheoryMarks) ||
    bpSections.reduce((sum, s) => sum + (Number(s.totalMarks) || 0), 0);
  const expectedQuestionCount = bpSections.reduce(
    (sum, s) => sum + (Number(s.questionCount) || 0),
    0
  );

  // 1. Total marks match official Blueprint
  checks.push({
    id: 'total_marks',
    label: '1. कुल अंक मिलान (Total Marks)',
    passed: Math.abs(computedTotalMarks - expectedTotalMarks) < 0.01,
    detail: `आधिकारिक: ${expectedTotalMarks} | जनरेटेड: ${computedTotalMarks}`,
    required: true,
  });

  // 2. Number of questions matches official design
  checks.push({
    id: 'question_count',
    label: '2. कुल प्रश्न संख्या (Question Count)',
    passed: computedQuestionCount === expectedQuestionCount,
    detail: `आधिकारिक: ${expectedQuestionCount} | जनरेटेड: ${computedQuestionCount}`,
    required: true,
  });

  // 3. Per-question marks correct
  const badMarks: number[] = [];
  bpSections.forEach((spec) => {
    const matched = sections.find((s) => s.code === spec.code);
    if (!matched) return;
    matched.questions.forEach((q) => {
      if (Math.abs((Number(q.marks) || 0) - (Number(spec.marksPerQuestion) || 0)) > 0.01) {
        badMarks.push(q.number);
      }
    });
  });
  checks.push({
    id: 'per_question_marks',
    label: '3. प्रत्येक प्रश्न के अंक (Marks Per Question)',
    passed: badMarks.length === 0,
    detail:
      badMarks.length === 0
        ? 'सभी प्रश्न सही अंक के हैं'
        : `बेमेल अंक वाले प्रश्न संख्या: ${badMarks.join(', ')}`,
    required: true,
  });

  // 4. Section-wise marks sum
  const secErrors: string[] = [];
  bpSections.forEach((spec) => {
    const matched = sections.find((s) => s.code === spec.code);
    if (!matched) {
      secErrors.push(`${spec.code} अनुपस्थित`);
      return;
    }
    const qSum = matched.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0);
    if (
      matched.questions.length !== Number(spec.questionCount) ||
      Math.abs(qSum - Number(spec.totalMarks)) > 0.01
    ) {
      secErrors.push(
        `${spec.code}: ${matched.questions.length}/${spec.questionCount} प्रश्न, ${qSum}/${spec.totalMarks} अंक`
      );
    }
  });
  checks.push({
    id: 'section_marks',
    label: '4. खण्ड-वार अंक योग (Section-wise Marks)',
    passed: secErrors.length === 0,
    detail: secErrors.length === 0 ? 'सभी खण्डों के अंक सही जुड़े हैं' : secErrors.join(' | '),
    required: true,
  });

  // 5. Chapter weightage check
  const cw = (blueprint.chapterWeightage || []).filter((c) => c.marks > 0);
  if (cw.length > 0) {
    const missing = cw.filter((c) => {
      const needle = c.chapterName.trim().toLowerCase().slice(0, 12);
      return !allQuestions.some((q) => q.chapter.toLowerCase().includes(needle));
    });
    checks.push({
      id: 'chapter_weightage',
      label: '5. अध्याय-वार भार (Chapter Weightage)',
      passed: missing.length === 0,
      detail:
        missing.length === 0
          ? `सभी ${cw.length} भारित अध्याय शामिल`
          : `छूटे अध्याय: ${missing.map((m) => m.chapterName).slice(0, 4).join(', ')}`,
      required: false,
    });
  } else {
    checks.push({
      id: 'chapter_weightage',
      label: '5. अध्याय-वार भार (Chapter Weightage)',
      passed: true,
      detail: 'आधिकारिक Blueprint में निर्दिष्ट नहीं',
      required: false,
    });
  }

  // 6. Difficulty distribution
  const diff = blueprint.difficultyDistribution || {};
  const hasDiff =
    (Number(diff.easy) || 0) + (Number(diff.medium) || 0) + (Number(diff.hard) || 0) > 0;
  checks.push({
    id: 'difficulty',
    label: '6. कठिनाई वितरण (Difficulty Distribution)',
    passed: hasDiff ? allQuestions.length > 0 : true,
    detail: hasDiff
      ? `आसान ${allQuestions.filter((q) => q.difficulty === 'easy').length} · मध्यम ${allQuestions.filter((q) => q.difficulty === 'medium').length} · कठिन ${allQuestions.filter((q) => q.difficulty === 'hard').length}`
      : 'Blueprint में निर्दिष्ट नहीं',
    required: false,
  });

  // 7. Required case-based questions
  const reqCase = bpSections
    .filter((s) => s.isCaseBased || s.questionType === 'case_based')
    .reduce((sum, s) => sum + (Number(s.questionCount) || 0), 0);
  const actCase = allQuestions.filter((q) => q.type === 'case_based' || Boolean(q.casePassage)).length;
  checks.push({
    id: 'case_based',
    label: '7. केस-आधारित प्रश्न (Case-Based)',
    passed: actCase >= reqCase,
    detail: `आवश्यक: ${reqCase} | शामिल: ${actCase}`,
    required: reqCase > 0,
  });

  // 8. Internal choices
  const reqChoice = bpSections.reduce((sum, s) => sum + (Number(s.internalChoiceCount) || 0), 0);
  const actChoice = allQuestions.filter((q) => Boolean(q.orAlternative?.trim())).length;
  checks.push({
    id: 'internal_choices',
    label: '8. आंतरिक विकल्प (Internal Choices / अथवा)',
    passed: actChoice >= reqChoice,
    detail: `आवश्यक: ${reqChoice} | शामिल: ${actChoice}`,
    required: reqChoice > 0,
  });

  // 9. Duration & instructions
  checks.push({
    id: 'duration_instructions',
    label: '9. समय व सामान्य निर्देश (Duration & Rules)',
    passed:
      blueprint.durationMinutes > 0 &&
      paper.durationMinutes === blueprint.durationMinutes &&
      paper.generalInstructions.length > 0,
    detail: `आधिकारिक: ${blueprint.durationMinutes} मि. | पेपर: ${paper.durationMinutes} मि.`,
    required: true,
  });

  const compliant = checks.filter((c) => c.required).every((c) => c.passed);
  return {
    compliant,
    checks,
    summary: compliant
      ? `Blueprint-सत्यापित मॉडल पेपर (${computedQuestionCount} प्रश्न, ${computedTotalMarks} अंक)।`
      : 'सत्यापन असफल: कृपया पेपर पुनः जनरेट करें या आधिकारिक Blueprint जांचें।',
    computedTotalMarks,
    expectedTotalMarks,
    computedQuestionCount,
    expectedQuestionCount,
  };
}

export function validateBlueprintCompleteness(bp: Partial<OfficialBlueprintRecord>): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!bp.subjectId) errors.push('विषय चयन आवश्यक है।');
  if (!bp.session?.trim()) errors.push('शैक्षणिक सत्र (जैसे 2026-27) आवश्यक है।');
  if (!bp.sourceTitle?.trim()) errors.push('आधिकारिक दस्तावेज़ शीर्षक आवश्यक है।');
  if (!bp.durationMinutes || bp.durationMinutes <= 0) errors.push('परीक्षा समय (मिनट) स्पष्ट होना आवश्यक है।');
  const sections = bp.sections || [];
  if (sections.length === 0) {
    errors.push('कम से कम एक खण्ड (Section) जोड़ना या निकालना आवश्यक है।');
  } else {
    const sumSecMarks = sections.reduce((acc, s) => acc + (Number(s.totalMarks) || 0), 0);
    if (!bp.totalTheoryMarks || bp.totalTheoryMarks <= 0) {
      errors.push('कुल थ्योरी अंक (Total Theory Marks) स्पष्ट होना आवश्यक है।');
    } else if (Math.abs(sumSecMarks - bp.totalTheoryMarks) > 0.01) {
      errors.push(
        `खण्ड-वार अंक योग (${sumSecMarks}) कुल थ्योरी अंक (${bp.totalTheoryMarks}) के बराबर नहीं है।`
      );
    }
    sections.forEach((s, idx) => {
      const expected = Number(s.questionCount) * Number(s.marksPerQuestion);
      if (Math.abs(expected - Number(s.totalMarks)) > 0.01) {
        errors.push(
          `खण्ड ${s.code || idx + 1}: ${s.questionCount} × ${s.marksPerQuestion} = ${expected}, लेकिन कुल अंक ${s.totalMarks} लिखे हैं।`
        );
      }
    });
  }
  return { valid: errors.length === 0, errors };
}
