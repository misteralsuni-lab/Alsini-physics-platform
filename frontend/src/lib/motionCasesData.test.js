import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCK2_ACCEL_EXAMPLES,
  DT_HYBRID_SEGMENTS,
  DT_HYBRID_PILLS,
  VT_HYBRID_PILLS,
  VT_ISOLATED_CASES,
  VT_COMBINED_STAGES,
  computeVtSegmentArea,
} from './motionCasesData.js';

describe('Section 1: Block 2 Acceleration Fade (Spec 1.6)', () => {
  it('defines Example 1 (u = 0) and Example 2 (u = 1.0) with identical a = 2.0 m/s²', () => {
    const [ex1, ex2] = BLOCK2_ACCEL_EXAMPLES;
    assert.equal((ex1.v - ex1.u) / ex1.t, 2.0);
    assert.equal((ex2.v - ex2.u) / ex2.t, 2.0);
    assert.equal(ex2.trapNote.showTrap, true);
    assert.equal(ex2.trapNote.wrongResult, '2.4 m/s²');
  });
});

describe('Section 2: Distance-Time Hybrid Card (Block 1, Spec 1.3-1.4)', () => {
  it('provides 4 single-row pills and exact segment speeds', () => {
    assert.equal(DT_HYBRID_PILLS.length, 4);
    const speeds = DT_HYBRID_SEGMENTS.map((seg) => (seg.d2 - seg.d1) / (seg.t2 - seg.t1));
    assert.deepEqual(speeds, [1.5, 0, 2.0]);
  });
});

describe('Section 3: Velocity-Time Hybrid Card (Block 3, Spec 1.7-1.9)', () => {
  it('provides 5 single-row pills and decomposes u > 0 into bottom rectangle + top triangle down to v = 0', () => {
    assert.equal(VT_HYBRID_PILLS.length, 5);
    const nonZero = VT_ISOLATED_CASES['accel-nonzero'];
    const area = computeVtSegmentArea(nonZero.t1, nonZero.t2, nonZero.v1, nonZero.v2);
    assert.equal(area.rectArea, 8);
    assert.equal(area.triArea, 12);
    assert.equal(area.totalArea, 20);
  });

  it('sums combined v-t journey stages to exact total distance 56.0 m', () => {
    const total = VT_COMBINED_STAGES.reduce((sum, stage) => {
      return sum + computeVtSegmentArea(stage.t1, stage.t2, stage.v1, stage.v2).totalArea;
    }, 0);
    assert.equal(total, 56);
  });
});

describe('Strict Edexcel notation and ADR-0005 / ADR-0006 guardrails', () => {
  it('contains zero delta symbols, zero em dashes, and zero forbidden terms', () => {
    const serialized = JSON.stringify({
      BLOCK2_ACCEL_EXAMPLES,
      DT_HYBRID_SEGMENTS,
      DT_HYBRID_PILLS,
      VT_HYBRID_PILLS,
      VT_ISOLATED_CASES,
      VT_COMBINED_STAGES,
    });
    assert.equal(/[\u0394\u2206]|delta[- ]?[tdv]/i.test(serialized), false, 'Found forbidden delta symbol');
    assert.equal(serialized.includes('\u2014'), false, 'Found forbidden em dash');
    assert.equal(/\b(50\s*Hz|Hz|frequency|ticker|force|drag)\b/i.test(serialized), false, 'Found forbidden term');
  });
});
