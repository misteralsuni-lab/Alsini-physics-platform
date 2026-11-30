import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  stripInternalCodesForStudent,
  cleanStudentHeading,
  formatStudentOrTeacherText,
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
});
