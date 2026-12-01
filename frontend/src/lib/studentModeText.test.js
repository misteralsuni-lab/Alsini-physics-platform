import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  stripInternalCodesForStudent,
  cleanStudentHeading,
  formatStudentOrTeacherText,
  STUDENT_SPEC_1_5_ACCURACY_TIPS,
  buildPracticalMethodsForView,
} from './studentModeText.js';

describe('studentModeText', () => {
  it('strips bracketed internal citation codes across all canonical prefixes', () => {
    const input =
      'Use average speed $v = \\dfrac{s}{t}$ [EQ-CH1-01] as shown in the block [BLK-01] and worked example [WE-1] [EXM-1.6] [PRC-1.5].';
    const out = stripInternalCodesForStudent(input);
    assert.equal(
      out,
      'Use average speed $v = \\dfrac{s}{t}$ as shown in the block and worked example.'
    );
  });

  it('strips multi-code brackets and bare internal tokens cleanly', () => {
    const input =
      'Check gradient [BLK-01, EQ-CH1-04] and practical setup (PRC-1.5) · EXM-1.6 — keep units clear.';
    const out = stripInternalCodesForStudent(input);
    assert.equal(out, 'Check gradient and practical setup — keep units clear.');
  });

  it('preserves normal physics terms, d-t/v-t labels, KaTeX math, and markdown lists', () => {
    const input = [
      '- Read the $d$-$t$ graph gradient: $v = \\dfrac{\\Delta d}{\\Delta t}$ [EQ-CH1-04]',
      '- Compare $v$-$t$ area for $5\\text{ m}$ East vs $-5\\text{ m}$ West [BLK-3].',
    ].join('\n');
    const expected = [
      '- Read the $d$-$t$ graph gradient: $v = \\dfrac{\\Delta d}{\\Delta t}$',
      '- Compare $v$-$t$ area for $5\\text{ m}$ East vs $-5\\text{ m}$ West.',
    ].join('\n');
    assert.equal(stripInternalCodesForStudent(input), expected);
  });

  it('cleans parenthetical spec numbers from headings in Student Mode', () => {
    assert.equal(
      cleanStudentHeading('Distance-time graphs and average speed (1.3, 1.4) [BLK-1]'),
      'Distance-time graphs and average speed'
    );
  });

  it('preserves internal codes verbatim in Teacher/Dev Mode', () => {
    const raw = 'Formula [EQ-CH1-01] verified against [EXM-1.6].';
    assert.equal(formatStudentOrTeacherText(raw, true), raw);
    assert.equal(formatStudentOrTeacherText(raw, false), 'Formula verified against.');
  });

  it('removes 50 Hz / ticker-timer cognitive overload in Student Mode practicals while keeping Teacher Mode intact', () => {
    const dbMethods = [
      {
        name: 'Ramp & Trolley Speed Measurement',
        summary: 'Measure average speed down a shallow ramp.',
        procedure_steps: ['Release from fixed mark.', 'Measure distance with a metre ruler.'],
        accuracy_notes: ['Always time from the front of the car.'],
      },
      {
        name: '50 Hz Ticker-Timer Trolley Tape',
        summary: 'At 50 Hz each dot-space is 0.02 s.',
        procedure_steps: ['Pass tape through the 50 Hz ticker-timer.'],
        accuracy_notes: [
          'At 50 Hz, each single dot interval is 0.02 s and each 10-space strip represents 0.20 s.',
          'Ignore any overlapping start dots where the trolley had not yet started moving cleanly.',
        ],
      },
    ];

    const studentView = buildPracticalMethodsForView(dbMethods, false);
    assert.equal(studentView.length, 1);
    assert.equal(studentView[0].name, 'Ramp & Trolley Speed Measurement');
    assert.deepEqual(studentView[0].accuracy_notes, STUDENT_SPEC_1_5_ACCURACY_TIPS);
    assert.equal(/50\s*hz|\bhz\b|frequency|ticker-timer|overlapping start dots/i.test(JSON.stringify(studentView)), false);

    // Fallback when only a ticker-timer method exists still produces clean Spec 1.5 tips
    const fallbackStudent = buildPracticalMethodsForView([dbMethods[1]], false);
    assert.equal(fallbackStudent.length, 1);
    assert.deepEqual(fallbackStudent[0].accuracy_notes, STUDENT_SPEC_1_5_ACCURACY_TIPS);
    assert.equal(/50\s*hz|\bhz\b|frequency|ticker-timer/i.test(JSON.stringify(fallbackStudent)), false);

    // Teacher/Dev Mode retains full technical methods verbatim
    const teacherView = buildPracticalMethodsForView(dbMethods, true);
    assert.equal(teacherView.length, 2);
    assert.equal(teacherView[1].name, '50 Hz Ticker-Timer Trolley Tape');
  });
});
