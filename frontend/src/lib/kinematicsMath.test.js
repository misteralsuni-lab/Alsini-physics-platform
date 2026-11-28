import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePiecewise,
  evaluatePiecewiseGradient,
  integratePiecewiseVT,
  sampleDTFromVT,
  computeCaliperGradient,
  computeVTAreaDecomposition,
  evaluateMotionStoryMatches,
  computeUniformAcceleration,
  buildSafeInteractiveState,
  CHAPTER1_GRAPH_PRESETS,
} from './kinematicsMath.js';

test('evaluatePiecewise interpolates linearly and clamps endpoints', () => {
  const pts = [
    { t: 0, y: 0 },
    { t: 4, y: 6 },
    { t: 7, y: 6 },
    { t: 10, y: 12 },
  ];
  assert.equal(evaluatePiecewise(pts, -2), 0);
  assert.equal(evaluatePiecewise(pts, 2), 3);
  assert.equal(evaluatePiecewise(pts, 5.5), 6);
  assert.equal(evaluatePiecewise(pts, 8.5), 9);
  assert.equal(evaluatePiecewise(pts, 14), 12);
});

test('evaluatePiecewiseGradient computes exact segment slopes', () => {
  const pts = CHAPTER1_GRAPH_PRESETS[1].dtPoints;
  assert.equal(evaluatePiecewiseGradient(pts, 1), 1.5);
  assert.equal(evaluatePiecewiseGradient(pts, 5), 0);
  assert.equal(evaluatePiecewiseGradient(pts, 9), 2);
});

test('computeCaliperGradient handles ordering, positive/negative slopes, and zero dt', () => {
  const forward = computeCaliperGradient({ t: 0, y: 0 }, { t: 4, y: 6 });
  assert.equal(forward.isValid, true);
  assert.equal(forward.deltaT, 4);
  assert.equal(forward.deltaY, 6);
  assert.equal(forward.gradient, 1.5);

  const reversed = computeCaliperGradient({ t: 10, y: 0 }, { t: 8, y: 8 });
  assert.equal(reversed.isValid, true);
  assert.equal(reversed.deltaT, 2);
  assert.equal(reversed.deltaY, -8);
  assert.equal(reversed.gradient, -4);

  const zeroSpan = computeCaliperGradient({ t: 4, y: 6 }, { t: 4, y: 6 });
  assert.equal(zeroSpan.isValid, false);
  assert.equal(zeroSpan.gradient, null);
});

test('computeVTAreaDecomposition decomposes triangle, rectangle, trapezium, and composite regions', () => {
  const vtBlock3 = CHAPTER1_GRAPH_PRESETS[3].vtPoints;

  // 0 -> 4 s: triangle (0.5 * 4 * 8 = 16 m)
  const tri = computeVTAreaDecomposition(vtBlock3, 0, 4);
  assert.equal(tri.shape, 'triangle');
  assert.equal(tri.triangleArea, 16);
  assert.equal(tri.rectangleArea, 0);
  assert.equal(tri.totalArea, 16);

  // 4 -> 8 s: rectangle (4 * 8 = 32 m)
  const rect = computeVTAreaDecomposition(vtBlock3, 4, 8);
  assert.equal(rect.shape, 'rectangle');
  assert.equal(rect.rectangleArea, 32);
  assert.equal(rect.triangleArea, 0);
  assert.equal(rect.totalArea, 32);

  // 0 -> 10 s: full composite (16 + 32 + 8 = 56 m)
  const full = computeVTAreaDecomposition(vtBlock3, 0, 10);
  assert.equal(full.shape, 'composite');
  assert.equal(full.rectangleArea, 32);
  assert.equal(full.triangleArea, 24);
  assert.equal(full.totalArea, 56);

  // Block 4 trapezium: u=4 m/s to v=12 m/s over 10 s -> rect=40 + tri=40 = 80 m
  const trap = computeVTAreaDecomposition(CHAPTER1_GRAPH_PRESETS[4].vtPoints, 0, 10);
  assert.equal(trap.shape, 'trapezium');
  assert.equal(trap.rectangleArea, 40);
  assert.equal(trap.triangleArea, 40);
  assert.equal(trap.totalArea, 80);
});

test('integratePiecewiseVT and sampleDTFromVT match exact uniform acceleration kinematics', () => {
  const vtBlock4 = CHAPTER1_GRAPH_PRESETS[4].vtPoints;
  // u = 4, a = 0.8 => s(t) = 4t + 0.4t^2; at t=5 -> 20 + 10 = 30 m; at t=10 -> 80 m
  assert.equal(Math.round(integratePiecewiseVT(vtBlock4, 5) * 100) / 100, 30);
  assert.equal(Math.round(integratePiecewiseVT(vtBlock4, 10) * 100) / 100, 80);

  const sampled = sampleDTFromVT(vtBlock4, 20);
  assert.equal(sampled.length, 21);
  assert.equal(sampled[0].y, 0);
  assert.equal(sampled[sampled.length - 1].y, 80);

  const check = computeUniformAcceleration({ u: 4, v: 12, a: 0.8, s: 80 });
  assert.equal(check.isConsistent, true);
  assert.equal(check.vSquared, 144);
  assert.equal(check.uSquaredPlus2as, 144);
});

test('evaluateMotionStoryMatches scores segment matching accurately', () => {
  const segments = CHAPTER1_GRAPH_PRESETS[1].motionStory.segments;
  const partial = evaluateMotionStoryMatches(
    { 'seg-0-4': 'steady-15', 'seg-4-7': 'faster-20', 'seg-7-10': 'faster-20' },
    segments
  );
  assert.equal(partial.matchedCount, 2);
  assert.equal(partial.total, 3);
  assert.equal(partial.allMatched, false);

  const full = evaluateMotionStoryMatches(
    { 'seg-0-4': 'steady-15', 'seg-4-7': 'at-rest', 'seg-7-10': 'faster-20' },
    segments
  );
  assert.equal(full.matchedCount, 3);
  assert.equal(full.allMatched, true);
});

test('buildSafeInteractiveState enforces allowlisted formula_ref and finite telemetry', () => {
  const valid = buildSafeInteractiveState({
    blockId: 'blk-1',
    blockSlug: 'distance-time-and-speed',
    specRefs: ['1.3', '1.4', 'bad-ref'],
    mode: 'graph',
    formulaRef: 'ch1.dt_gradient',
    graph: {
      graphType: 'd-t',
      t: 4,
      caliper: { p1: { t: 0, y: 0 }, p2: { t: 4, y: 6 } },
    },
  });
  assert.equal(valid.formula_ref, 'ch1.dt_gradient');
  assert.deepEqual(valid.spec_refs, ['1.3', '1.4']);
  assert.equal(valid.graph.caliper.gradient, 1.5);

  const spoofed = buildSafeInteractiveState({
    formulaRef: 'malicious_injection',
    mode: 'invalid_mode',
    graph: { graphType: 'v-t', t: Number.NaN },
  });
  assert.equal(spoofed.formula_ref, undefined);
  assert.equal(spoofed.mode, 'lesson');
  assert.equal(spoofed.graph.t, undefined);
});
