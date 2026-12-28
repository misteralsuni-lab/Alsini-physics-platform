import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  selectExamScale,
  valueToSmallSquares,
  smallSquaresToValue,
  smallSquaresToPixel,
  valueToPixel,
  pixelToValue,
  isPointWithinSmallSquareTolerance,
  evaluateStudentPlot,
} from './eduvleGraphMath.js';

describe('eduvleGraphMath', () => {
  it('selects clean {1, 2, 5} x 10^m Edexcel exam scales with >= 50% grid coverage', () => {
    const datasets = [1.55, 1.2, 0.8, 4.7, 23.5, 0.085, 140];
    for (const maxVal of datasets) {
      const scale = selectExamScale(maxVal, { minValue: 0, majorBlocks: 6, smallPerMajor: 5 });
      assert.ok(scale.max >= maxVal, `axisMax ${scale.max} must enclose ${maxVal}`);
      assert.ok(scale.coverage >= 0.5, `coverage ${scale.coverage} must be >= 0.50 for ${maxVal}`);
      assert.equal(scale.meetsCoverage, true);

      // Verify majorStep mantissa belongs to {1, 2, 5}
      const exp = Math.floor(Math.log10(scale.majorStep));
      const mantissa = Math.round((scale.majorStep / 10 ** exp) * 1000) / 1000;
      assert.ok(
        [1, 2, 5].includes(mantissa),
        `majorStep ${scale.majorStep} (mantissa ${mantissa}) must be in {1, 2, 5} x 10^m`
      );
      assert.ok(Math.abs(scale.smallStep - scale.majorStep / 5) < 1e-6);
      assert.equal(scale.totalSmallSquares, scale.majorBlocks * 5);
    }
  });

  it('implements the Master Plotting Equation n_small = (q - q_min) / dq_small, inverse smallSquaresToValue, and exact pixel round-trips', () => {
    assert.equal(valueToSmallSquares(1.33, 0, 0.05), 26.6);
    assert.equal(valueToSmallSquares(0.8, 0, 0.05), 16);
    assert.equal(valueToSmallSquares(1.5, 0.5, 0.05), 20);
    assert.equal(smallSquaresToValue(26.6, 0, 0.05), 1.33);
    assert.equal(smallSquaresToValue(16, 0, 0.05), 0.8);
    assert.equal(smallSquaresToValue(20, 0.5, 0.05), 1.5);

    const originX = 64;
    const spanX = 552;
    const originY = 24;
    const spanY = 384;

    const pxX = valueToPixel(1.33, 0, 1.8, originX, spanX, false);
    const pxFromSq = smallSquaresToPixel(26.6, 36, originX, spanX, false);
    assert.ok(Math.abs(pxX - pxFromSq) < 1e-6);

    const invX = pixelToValue(pxX, 0, 1.8, originX, spanX, false);
    assert.ok(Math.abs(invX - 1.33) < 1e-3);

    const pxY = valueToPixel(0.8, 0, 1.2, originY, spanY, true);
    const pyFromSq = smallSquaresToPixel(16, 24, originY, spanY, true);
    assert.ok(Math.abs(pxY - pyFromSq) < 1e-6);

    const invY = pixelToValue(pxY, 0, 1.2, originY, spanY, true);
    assert.ok(Math.abs(invY - 0.8) < 1e-3);
  });

  it('enforces Edexcel AO3 +/-0.5 small-square tolerance and anomaly circling marks', () => {
    const xAxis = { min: 0, smallStep: 0.05 };
    const yAxis = { min: 0, smallStep: 0.05 };
    const target = { x: 1.33, y: 0.8 };

    // Exactly +/-0.5 small square (0.025) passes; +/-0.6 small square (0.03) fails
    assert.equal(
      isPointWithinSmallSquareTolerance({ x: 1.355, y: 0.825 }, target, {
        xMin: 0,
        xSmallStep: 0.05,
        yMin: 0,
        ySmallStep: 0.05,
        toleranceSmallSquares: 0.5,
      }),
      true
    );
    assert.equal(
      isPointWithinSmallSquareTolerance({ x: 1.361, y: 0.8 }, target, {
        xMin: 0,
        xSmallStep: 0.05,
        yMin: 0,
        ySmallStep: 0.05,
        toleranceSmallSquares: 0.5,
      }),
      false
    );
    // Optional +/-1.0 small-square tablet tolerance accepts 0.62 sq offset
    assert.equal(
      isPointWithinSmallSquareTolerance({ x: 1.361, y: 0.8 }, target, {
        xMin: 0,
        xSmallStep: 0.05,
        yMin: 0,
        ySmallStep: 0.05,
        toleranceSmallSquares: 1.0,
      }),
      true
    );

    const targets = [
      { x: 0.67, y: 0.2 },
      { x: 0.94, y: 0.4 },
      { x: 1.15, y: 0.6 },
      { x: 1.33, y: 0.8 },
      { x: 1.49, y: 1.0 },
    ];

    const partial = evaluateStudentPlot({
      plottedPoints: targets,
      targets,
      xAxis,
      yAxis,
      toleranceSmallSquares: 0.5,
      hasAnomaly: true,
      anomalyCircled: false,
    });
    assert.equal(partial.matchedCount, 5);
    assert.equal(partial.earnedMarks, 5);
    assert.equal(partial.totalMarks, 6);
    assert.equal(partial.isFullMarks, false);

    const full = evaluateStudentPlot({
      plottedPoints: targets,
      targets,
      xAxis,
      yAxis,
      toleranceSmallSquares: 0.5,
      hasAnomaly: true,
      anomalyCircled: true,
    });
    assert.equal(full.earnedMarks, 6);
    assert.equal(full.totalMarks, 6);
    assert.equal(full.isFullMarks, true);
  });

  it('handles exact scale selection boundaries, non-zero minValue, tie-breaking, and fallback scales', () => {
    // Exact 6-block fit: dataSpan = 1.2 -> majorStep = 0.2, majorBlocks = 6, coverage = 1
    const exactFit = selectExamScale(1.2, {
      minValue: 0,
      majorBlocks: 6,
      smallPerMajor: 5,
      minMajorBlocks: 4,
      maxMajorBlocks: 10,
    });
    assert.equal(exactFit.majorStep, 0.2);
    assert.equal(exactFit.majorBlocks, 6);
    assert.equal(exactFit.max, 1.2);
    assert.equal(exactFit.coverage, 1);

    // Non-zero minValue and exact 50% coverage boundary
    const shifted = selectExamScale(16, { minValue: 10, majorBlocks: 6, minMajorBlocks: 4, maxMajorBlocks: 10 });
    assert.equal(shifted.min, 10);
    assert.equal(shifted.max, 16);
    assert.equal(shifted.majorStep, 1);
    assert.equal(shifted.coverage, 1);

    const exactHalfCoverage = selectExamScale(1, {
      minValue: 0,
      majorBlocks: 4,
      minMajorBlocks: 4,
      maxMajorBlocks: 4,
    });
    assert.equal(exactHalfCoverage.majorStep, 0.5);
    assert.equal(exactHalfCoverage.max, 2);
    assert.equal(exactHalfCoverage.coverage, 0.5);
    assert.equal(exactHalfCoverage.meetsCoverage, true);

    // Tie-breaking: equal blockDelta around preferredBlocks=6 picks higher coverage (5 blocks over 7 blocks)
    const tieBreak = selectExamScale(4.8, {
      minValue: 0,
      majorBlocks: 6,
      minMajorBlocks: 4,
      maxMajorBlocks: 10,
    });
    assert.equal(tieBreak.majorStep, 1);
    assert.equal(tieBreak.majorBlocks, 5);
    assert.equal(tieBreak.coverage, 0.96);

    // Candidate with meetsCoverage=true beats earlier meetsCoverage=false candidate
    const coverageWins = selectExamScale(0.55, {
      minValue: 0,
      majorBlocks: 5,
      minMajorBlocks: 5,
      maxMajorBlocks: 10,
    });
    assert.equal(coverageWins.meetsCoverage, true);
    assert.equal(coverageWins.majorStep, 0.2);
    assert.equal(coverageWins.majorBlocks, 5);

    // Defensive parameter sanitization: NaN / <= qMin maxDataValue, falsy/fractional/clamped block counts
    const invalidMax = selectExamScale(NaN, { minValue: 2 });
    assert.equal(invalidMax.min, 2);
    assert.ok(invalidMax.max >= 3);

    const equalMax = selectExamScale(2, { minValue: 2 });
    assert.equal(equalMax.min, 2);
    assert.ok(equalMax.max >= 3);

    const defaultedOpts = selectExamScale(1.2, {
      minValue: 0,
      majorBlocks: 0,
      smallPerMajor: 0,
      minMajorBlocks: 0,
      maxMajorBlocks: 0,
    });
    assert.equal(defaultedOpts.smallPerMajor, 5);
    assert.equal(defaultedOpts.majorBlocks, 6);

    const fractionalOpts = selectExamScale(5.0, {
      minValue: 0,
      majorBlocks: 4.9,
      smallPerMajor: 4.9,
      minMajorBlocks: 4,
      maxMajorBlocks: 10,
    });
    assert.equal(fractionalOpts.smallPerMajor, 4);
    assert.equal(fractionalOpts.majorBlocks, 4);

    // minMajorBlocks and maxMajorBlocks floor truncation + default maxMajorBlocks=10
    const floorMinBlocks = selectExamScale(0.3, {
      minValue: 0,
      majorBlocks: 4,
      minMajorBlocks: 4.9,
      maxMajorBlocks: 10,
    });
    assert.equal(floorMinBlocks.majorBlocks, 4);

    const defaultMaxBlocks = selectExamScale(0.9, {
      minValue: 0,
      majorBlocks: 6,
      minMajorBlocks: 7,
      maxMajorBlocks: 0,
    });
    assert.equal(defaultMaxBlocks.majorBlocks, 7);

    const floorMaxBlocksFallback = selectExamScale(0.8, {
      minValue: 0,
      majorBlocks: 6,
      minMajorBlocks: 8,
      maxMajorBlocks: 7.9,
    });
    assert.equal(floorMaxBlocksFallback.majorBlocks, 6);

    // Large preferredBlocks verifies targetStep = dataSpan / preferredBlocks and baseExp = Math.floor(...)
    const manyBlocks = selectExamScale(2, {
      minValue: 0,
      majorBlocks: 20,
      minMajorBlocks: 4,
      maxMajorBlocks: 20,
    });
    assert.equal(manyBlocks.majorStep, 0.1);
    assert.equal(manyBlocks.majorBlocks, 20);

    // Smaller blockDelta (0) beats later candidate with higher coverage (1.0) but larger blockDelta (5)
    const deltaBeatsCoverage = selectExamScale(1.5, {
      minValue: 0,
      majorBlocks: 8,
      minMajorBlocks: 3,
      maxMajorBlocks: 10,
    });
    assert.equal(deltaBeatsCoverage.majorStep, 0.2);
    assert.equal(deltaBeatsCoverage.majorBlocks, 8);

    const clampedMin = selectExamScale(0.3, {
      minValue: 0,
      majorBlocks: 1,
      minMajorBlocks: 1,
      maxMajorBlocks: 1,
    });
    assert.equal(clampedMin.majorBlocks, 2);

    // Exact blocks === maxBlocks boundary must be accepted (not skipped)
    const exactMaxBlocks = selectExamScale(0.7, {
      minValue: 0,
      majorBlocks: 7,
      minMajorBlocks: 7,
      maxMajorBlocks: 7,
    });
    assert.equal(exactMaxBlocks.majorBlocks, 7);
    assert.equal(exactMaxBlocks.majorStep, 0.1);

    // Fallback branch when minMajorBlocks > maxMajorBlocks leaves no clean candidate (fallbackMajor = 2 !== 1)
    const fallback = selectExamScale(14, {
      minValue: 2,
      majorBlocks: 6,
      smallPerMajor: 5,
      minMajorBlocks: 12,
      maxMajorBlocks: 6,
    });
    assert.equal(fallback.min, 2);
    assert.equal(fallback.max, 14);
    assert.equal(fallback.majorStep, 2);
    assert.equal(fallback.smallStep, 0.4);
    assert.equal(fallback.majorBlocks, 6);
    assert.equal(fallback.totalSmallSquares, 30);
    assert.equal(fallback.coverage, 1);
    assert.equal(fallback.meetsCoverage, true);
  });

  it('guards rounding, non-finite inputs, epsilon boundaries, non-zero origins, and plot defaults', () => {
    // Rounding uses Math.round (not Math.floor)
    assert.equal(valueToSmallSquares(2, 0, 3), 0.6667);

    // Non-finite and EPSILON guards on valueToSmallSquares & smallSquaresToValue
    assert.equal(valueToSmallSquares(NaN, 0, 0.05), 0);
    assert.equal(valueToSmallSquares(1, 0, NaN), 0);
    assert.equal(valueToSmallSquares(1, 0, 0), 0);
    assert.equal(valueToSmallSquares(1, 0, 1e-9), 0);
    assert.equal(smallSquaresToValue(NaN, 2, 0.05), 2);
    assert.equal(smallSquaresToValue(10, 2, NaN), 2);

    // Default invert=false (asymmetric points so invert=true produces a different pixel/value), non-zero qMin, and degenerate guards
    assert.equal(smallSquaresToPixel(2, 10, 20, 100), 40);
    assert.equal(smallSquaresToPixel(5, NaN, 20, 100), 20);
    assert.equal(smallSquaresToPixel(5, 1e-9, 20, 100), 20);

    assert.equal(valueToPixel(1.5, 1, 3, 20, 100), 45);
    assert.equal(valueToPixel(2, 1, NaN, 20, 100), 20);
    assert.equal(valueToPixel(2, 0, 1e-9, 20, 100), 20);

    assert.equal(pixelToValue(45, 1, 3, 20, 100), 1.5);
    assert.equal(pixelToValue(70, 1, 3, 20, NaN), 1);
    assert.equal(pixelToValue(70, 1, 3, 20, 1e-9), 1);

    // Null point/target guards
    assert.equal(isPointWithinSmallSquareTolerance(null, { x: 1, y: 1 }), false);
    assert.equal(isPointWithinSmallSquareTolerance({ x: 1, y: 1 }, null), false);

    // evaluateStudentPlot defaults (hasAnomaly=false, anomalyCircled=false) and empty targets isFullMarks=false
    const noAnomaly = evaluateStudentPlot({
      plottedPoints: [{ x: 0.5, y: 0.5 }],
      targets: [{ x: 0.5, y: 0.5 }],
    });
    assert.equal(noAnomaly.totalMarks, 1);
    assert.equal(noAnomaly.earnedMarks, 1);
    assert.equal(noAnomaly.anomalyCircled, false);
    assert.equal(noAnomaly.isFullMarks, true);

    const emptyPlot = evaluateStudentPlot({ plottedPoints: [], targets: [] });
    assert.equal(emptyPlot.totalMarks, 0);
    assert.equal(emptyPlot.isFullMarks, false);
  });
});
