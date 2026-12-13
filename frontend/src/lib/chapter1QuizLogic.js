import { formatStudentOrTeacherText } from './studentModeText.js';

const WRITTEN_ARCHETYPES = new Set(['structured', 'practical_method']);

/**
 * Filter Chapter 1 quiz questions by learning block, specification point,
 * and archetype group (`mcq`, `calculation`, `written`).
 */
export function filterQuizQuestions(questions = [], filters = {}) {
  const list = Array.isArray(questions) ? questions : [];
  const { blockIndex = null, specRef = null, typeGroup = null } = filters || {};

  return list.filter((q) => {
    if (blockIndex !== null && blockIndex !== '' && blockIndex !== 'all') {
      if (Number(q.block_index) !== Number(blockIndex)) return false;
    }
    if (specRef && specRef !== 'all') {
      const specs = Array.isArray(q.spec_refs) ? q.spec_refs : [];
      if (!specs.includes(String(specRef))) return false;
    }
    if (typeGroup && typeGroup !== 'all') {
      const qType = String(q.question_type || '').toLowerCase();
      if (typeGroup === 'written') {
        if (!WRITTEN_ARCHETYPES.has(qType)) return false;
      } else if (qType !== String(typeGroup).toLowerCase()) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Compute calm, untimed Chapter 1 quiz mastery metrics from best attempts and
 * live marking outcomes.
 */
export function summarizeQuizMastery(questions = [], resultsByQuestionId = {}) {
  const list = Array.isArray(questions) ? questions : [];
  const resultsMap = resultsByQuestionId && typeof resultsByQuestionId === 'object'
    ? resultsByQuestionId
    : {};

  let answeredQuestions = 0;
  let fullMarkQuestions = 0;
  let earnedMarks = 0;
  let totalAvailableMarks = 0;

  for (const q of list) {
    const maxScore = Math.max(0, Number(q?.max_score || 0));
    totalAvailableMarks += maxScore;

    const result = q?.question_id ? resultsMap[q.question_id] : null;
    if (!result || result.isError || typeof result.marks_awarded !== 'number') {
      continue;
    }

    const total = Math.max(maxScore, Number(result.total_marks || maxScore));
    const awarded = Math.max(0, Math.min(total, Number(result.marks_awarded)));
    answeredQuestions += 1;
    earnedMarks += awarded;
    if (total > 0 && awarded >= total) {
      fullMarkQuestions += 1;
    }
  }

  const masteryPercent = totalAvailableMarks > 0
    ? Math.round((earnedMarks / totalAvailableMarks) * 100)
    : 0;

  return {
    totalQuestions: list.length,
    answeredQuestions,
    fullMarkQuestions,
    earnedMarks,
    totalAvailableMarks,
    masteryPercent,
  };
}

/**
 * Validate a student's draft MCQ selection or written working on submission
 * without showing premature typing errors.
 */
export function validateQuizDraftAnswer(question, rawAnswer) {
  const trimmed = String(rawAnswer ?? '').trim();
  const isMcq = question?.question_type === 'mcq';

  if (isMcq) {
    if (!trimmed) {
      return {
        valid: false,
        message: 'Select one option before submitting for marking.',
      };
    }
    const options = Array.isArray(question?.options) ? question.options : [];
    if (options.length > 0) {
      const normalized = trimmed.toLowerCase();
      const matched = options.some((opt) => String(opt.id || '').toLowerCase() === normalized);
      if (!matched) {
        return {
          valid: false,
          message: 'Select one of the listed options before submitting.',
        };
      }
    }
    return { valid: true, message: '' };
  }

  if (!trimmed) {
    return {
      valid: false,
      message: 'Write your physics working or answer before submitting.',
    };
  }

  return { valid: true, message: '' };
}

/**
 * Build a strictly allowlisted `InteractiveState` payload (`mode: 'quiz'`)
 * matching the backend Pydantic contract for Socratic AI Tutor grounding.
 */
export function buildQuizTutorInteractiveState({
  question,
  result = null,
  attemptCount = 0,
  hintLevel = 0,
}) {
  const quizPayload = {
    question_id: String(question?.question_id || ''),
    question_index: Math.max(1, Number(question?.question_index || 1)),
    question_type: String(question?.question_type || 'structured'),
    max_score: Math.max(1, Number(question?.max_score || 1)),
    attempt_count: Math.max(0, Number(attemptCount || 0)),
    hint_level: Math.max(0, Number(hintLevel || 0)),
  };

  if (result && !result.isError && typeof result.marks_awarded === 'number') {
    quizPayload.score = Math.max(0, Number(result.marks_awarded));
  }

  return {
    mode: 'quiz',
    spec_refs: Array.isArray(question?.spec_refs) ? [...question.spec_refs] : [],
    formula_ref: question?.formula_ref || null,
    quiz: quizPayload,
  };
}

/**
 * Gate internal citation tags (e.g. `[PRC-1.5]`, `[EQ-CH1-01]`) out of
 * Student Mode explanations while preserving them verbatim in Teacher/Dev Mode.
 */
export function formatQuizExplanationForMode(rawText, isTeacherMode = false) {
  return formatStudentOrTeacherText(String(rawText ?? ''), Boolean(isTeacherMode));
}

/**
 * Determine whether internal RAG provenance badges and model metadata should
 * render on quiz feedback cards.
 */
export function shouldRenderQuizProvenance(isTeacherMode = false) {
  return Boolean(isTeacherMode);
}
