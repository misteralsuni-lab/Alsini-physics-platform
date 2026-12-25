import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CALM_BLOCK1_FOUNDATION_MD,
  normalizeCalmProseMath,
  formatWorkedExampleStage,
} from './calmStudyContent.js';

describe('Calm study content helpers (src/lib/calmStudyContent.js)', () => {
  it('keeps Block 1 Slide 1 concise (~50-65 words), sans-serif values, zero double colons or delta symbols', () => {
    const words = CALM_BLOCK1_FOUNDATION_MD.replace(/[*`-]/g, ' ').trim().split(/\s+/);
    assert.ok(words.length >= 45 && words.length <= 68, `Expected 45-68 words, got ${words.length}`);
    assert.equal(CALM_BLOCK1_FOUNDATION_MD.includes('$'), false);
    assert.equal(/:\s*[^:\n]+:/.test(CALM_BLOCK1_FOUNDATION_MD), false);
    assert.equal(/Δ|\\Delta|delta\s+t/i.test(CALM_BLOCK1_FOUNDATION_MD), false);
    assert.equal(CALM_BLOCK1_FOUNDATION_MD.includes('—'), false);
  });

  it('converts simple inline value+unit KaTeX to plain sans-serif while preserving stacked equations', () => {
    assert.equal(
      normalizeCalmProseMath('A runner covers $100\\text{ m}$ in $12.5\\text{ s}$.'),
      'A runner covers 100 m in 12.5 s.'
    );
    assert.equal(
      normalizeCalmProseMath('Write $v = \\dfrac{s}{t}$ and substitute $4.5\\text{ m}$ over $3.0\\text{ s}$.'),
      'Write $v = \\dfrac{s}{t}$ and substitute 4.5 m over 3.0 s.'
    );
  });

  it('replaces I Do / We Do teacher jargon in Student Mode while preserving Teacher Mode', () => {
    assert.equal(formatWorkedExampleStage('We Do · Guided Walkthrough', { calmVariant: true, isTeacherMode: false }), 'Guided Practice');
    assert.equal(formatWorkedExampleStage('I Do · Worked Model', { calmVariant: true, isTeacherMode: false }), 'Worked Example');
    assert.equal(formatWorkedExampleStage('We Do · Guided Walkthrough', { calmVariant: true, isTeacherMode: true }), 'We Do · Guided Walkthrough');
    assert.equal(formatWorkedExampleStage('We Do · Guided Walkthrough', { calmVariant: false, isTeacherMode: false }), 'We Do · Guided Walkthrough');
  });
});
