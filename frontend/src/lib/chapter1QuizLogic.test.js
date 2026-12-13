import test from 'node:test';
import assert from 'node:assert/strict';

import {
  filterQuizQuestions,
  summarizeQuizMastery,
  validateQuizDraftAnswer,
  buildQuizTutorInteractiveState,
  formatQuizExplanationForMode,
  shouldRenderQuizProvenance,
} from './chapter1QuizLogic.js';

const SAMPLE_QUESTIONS = [
  {
    question_id: 'ch1-q01',
    question_index: 1,
    block_index: 1,
    question_type: 'mcq',
    spec_refs: ['1.3'],
    max_score: 1,
    formula_ref: 'ch1.dt_gradient',
    options: [
      { id: 'a', label: 'Constant speed' },
      { id: 'b', label: 'Increasing speed (accelerating)' },
    ],
  },
  {
    question_id: 'ch1-q02',
    question_index: 2,
    block_index: 1,
    question_type: 'calculation',
    spec_refs: ['1.4'],
    max_score: 3,
    formula_ref: 'ch1.average_speed',
  },
  {
    question_id: 'ch1-q06',
    question_index: 6,
    block_index: 2,
    question_type: 'practical_method',
    spec_refs: ['1.5'],
    max_score: 4,
    formula_ref: 'ch1.average_speed',
  },
];

test('chapter1QuizLogic', async (t) => {
  await t.test('filters questions cleanly by block, spec, and archetype group', () => {
    assert.equal(filterQuizQuestions(SAMPLE_QUESTIONS, {}).length, 3);
    assert.deepEqual(
      filterQuizQuestions(SAMPLE_QUESTIONS, { blockIndex: 1 }).map((q) => q.question_id),
      ['ch1-q01', 'ch1-q02']
    );
    assert.deepEqual(
      filterQuizQuestions(SAMPLE_QUESTIONS, { specRef: '1.5' }).map((q) => q.question_id),
      ['ch1-q06']
    );
    assert.deepEqual(
      filterQuizQuestions(SAMPLE_QUESTIONS, { typeGroup: 'written' }).map((q) => q.question_id),
      ['ch1-q06']
    );
  });

  await t.test('computes calm untimed mastery summary from best attempts and live results', () => {
    const resultsByQuestionId = {
      'ch1-q01': { marks_awarded: 1, total_marks: 1 },
      'ch1-q02': { marks_awarded: 2, total_marks: 3 },
    };
    const summary = summarizeQuizMastery(SAMPLE_QUESTIONS, resultsByQuestionId);
    assert.equal(summary.totalQuestions, 3);
    assert.equal(summary.answeredQuestions, 2);
    assert.equal(summary.fullMarkQuestions, 1);
    assert.equal(summary.earnedMarks, 3);
    assert.equal(summary.totalAvailableMarks, 8);
    assert.equal(summary.masteryPercent, 38);
  });

  await t.test('validates MCQ selection and written answers without premature typing errors', () => {
    assert.equal(validateQuizDraftAnswer(SAMPLE_QUESTIONS[0], '').valid, false);
    assert.equal(validateQuizDraftAnswer(SAMPLE_QUESTIONS[0], 'b').valid, true);
    assert.equal(validateQuizDraftAnswer(SAMPLE_QUESTIONS[1], '   ').valid, false);
    assert.equal(validateQuizDraftAnswer(SAMPLE_QUESTIONS[1], 'v = 1800 / 150 = 12 m/s').valid, true);
  });

  await t.test('builds strictly valid InteractiveState (mode: quiz) matching backend Pydantic contract', () => {
    const state = buildQuizTutorInteractiveState({
      question: SAMPLE_QUESTIONS[2],
      result: { marks_awarded: 2, total_marks: 4 },
      attemptCount: 2,
      hintLevel: 1,
    });
    assert.equal(state.mode, 'quiz');
    assert.deepEqual(state.spec_refs, ['1.5']);
    assert.equal(state.formula_ref, 'ch1.average_speed');
    assert.deepEqual(state.quiz, {
      question_id: 'ch1-q06',
      question_index: 6,
      question_type: 'practical_method',
      max_score: 4,
      score: 2,
      attempt_count: 2,
      hint_level: 1,
    });
  });

  await t.test('strips internal citation tags and hides provenance in Student Mode only', () => {
    const raw = '- **Apparatus [PRC-1.5]:** Measure distance with a metre ruler [EQ-CH1-01].';
    const studentCopy = formatQuizExplanationForMode(raw, false);
    const teacherCopy = formatQuizExplanationForMode(raw, true);

    assert.equal(studentCopy.includes('PRC-1.5'), false);
    assert.equal(studentCopy.includes('EQ-CH1-01'), false);
    assert.equal(teacherCopy.includes('[PRC-1.5]'), true);
    assert.equal(shouldRenderQuizProvenance(false), false);
    assert.equal(shouldRenderQuizProvenance(true), true);
  });
});
