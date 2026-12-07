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
});
