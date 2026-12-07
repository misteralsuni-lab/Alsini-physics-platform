/**
 * eduvleGraphMath.js
 * Reusable, deterministic graph-plotting math engine for EDUVLE practicals and
 * lessons (EDUVLE_Graph_Plotting_Master_Spec.md).
 *
 * Implements:
 * 1. The Master Plotting Equation: n_small = (q - q_min) / delta_q_small
 * 2. Automatic Edexcel AO3 scale selection ({1, 2, 5} x 10^m, >= 50% grid coverage)
 * 3. Deterministic SVG pixel mapping and inverse cursor readout
 * 4. Edexcel AO3 +/-0.5 small-square point plotting & anomaly-circling grading
 *
 * Strictly ADR-0005 compliant: pure axis/grid mathematics with zero out-of-spec terms.
 */

const CLEAN_MANTISSAS = Object.freeze([1, 2, 5]);
const EPSILON = 1e-9;

function roundClean(value, decimals = 6) {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Automatic Edexcel AO3 Scale Selection (>= 50% grid coverage).
 * Chooses the smallest clean major step from {1, 2, 5} x 10^m such that:
 *   1) axisMax >= maxDataValue (all plotted points + anomalies fit inside grid)
 *   2) (maxDataValue - minValue) / (axisMax - minValue) >= 0.50
 */
export function selectExamScale(
  maxDataValue,
  {
    minValue = 0,
    majorBlocks = 6,
    smallPerMajor = 5,
    minMajorBlocks = 4,
    maxMajorBlocks = 10,
  } = {}
) {
  const qMin = Number.isFinite(minValue) ? minValue : 0;
  const safeDataMax = Number.isFinite(maxDataValue) && maxDataValue > qMin ? maxDataValue : qMin + 1;
  const dataSpan = safeDataMax - qMin;
  const k = Math.max(1, Math.floor(Number(smallPerMajor) || 5));
  const preferredBlocks = Math.max(2, Math.floor(Number(majorBlocks) || 6));
  const minBlocks = Math.max(2, Math.floor(Number(minMajorBlocks) || 4));
  const maxBlocks = Math.max(preferredBlocks, Math.floor(Number(maxMajorBlocks) || 10));

  const targetStep = dataSpan / preferredBlocks;
  const baseExp = Math.floor(Math.log10(Math.max(EPSILON, targetStep)));

  let bestCandidate = null;

  for (let exp = baseExp - 1; exp <= baseExp + 2; exp += 1) {
    const scalePow = 10 ** exp;
    for (const mantissa of CLEAN_MANTISSAS) {
      const majorStep = roundClean(mantissa * scalePow, 6);
      if (majorStep <= 0) continue;

      const requiredBlocks = Math.ceil((dataSpan - EPSILON) / majorStep);
      const blocks = Math.max(minBlocks, requiredBlocks);
      if (blocks > maxBlocks) continue;

      const qMax = roundClean(qMin + blocks * majorStep, 6);
      if (qMax + EPSILON < safeDataMax) continue;

      const coverage = dataSpan / (qMax - qMin);
      const meetsCoverage = coverage >= 0.5 - EPSILON;

      const blockDelta = Math.abs(blocks - preferredBlocks);
      const candidate = {
        min: qMin,
        max: qMax,
        majorStep,
        smallStep: roundClean(majorStep / k, 6),
        majorBlocks: blocks,
        smallPerMajor: k,
        totalSmallSquares: blocks * k,
        coverage: roundClean(coverage, 4),
        meetsCoverage,
        blockDelta,
      };

      if (!bestCandidate) {
        bestCandidate = candidate;
        continue;
      }

      if (candidate.meetsCoverage && !bestCandidate.meetsCoverage) {
        bestCandidate = candidate;
      } else if (candidate.meetsCoverage === bestCandidate.meetsCoverage) {
        if (
          candidate.blockDelta < bestCandidate.blockDelta ||
          (candidate.blockDelta === bestCandidate.blockDelta &&
            candidate.coverage > bestCandidate.coverage)
        ) {
          bestCandidate = candidate;
        }
      }
    }
  }

  if (!bestCandidate) {
    const fallbackMajor = roundClean(dataSpan / preferredBlocks, 6) || 1;
    const qMax = roundClean(qMin + fallbackMajor * preferredBlocks, 6);
    return {
      min: qMin,
      max: qMax,
      majorStep: fallbackMajor,
      smallStep: roundClean(fallbackMajor / k, 6),
      majorBlocks: preferredBlocks,
      smallPerMajor: k,
      totalSmallSquares: preferredBlocks * k,
      coverage: roundClean(dataSpan / Math.max(EPSILON, qMax - qMin), 4),
      meetsCoverage: true,
    };
  }

  const { blockDelta: _omit, ...scale } = bestCandidate;
  return scale;
}

/**
 * Master Plotting Equation:
 *   n_small = (q - q_min) / delta_q_small
 */
export function valueToSmallSquares(value, qMin = 0, deltaQSmall = 0.05) {
  if (!Number.isFinite(value) || !Number.isFinite(deltaQSmall) || deltaQSmall <= EPSILON) {
    return 0;
  }
  return roundClean((value - qMin) / deltaQSmall, 4);
}

/**
 * Inverse Master Plotting Equation:
 *   q = q_min + n_small * delta_q_small
 */
export function smallSquaresToValue(nSmall, qMin = 0, deltaQSmall = 0.05) {
  if (!Number.isFinite(nSmall) || !Number.isFinite(deltaQSmall)) {
    return qMin;
  }
  return roundClean(qMin + nSmall * deltaQSmall, 4);
}

/**
 * Convert small-square grid coordinate to SVG pixel coordinate.
 * Set `invert = true` for the vertical y-axis (where y = 0 sits at originPx + spanPx).
 */
export function smallSquaresToPixel(
  nSmall,
  totalSmallSquares,
  originPx,
  spanPx,
  invert = false
) {
  if (!Number.isFinite(totalSmallSquares) || totalSmallSquares <= EPSILON) {
    return originPx;
  }
  const frac = nSmall / totalSmallSquares;
  return invert ? originPx + spanPx - frac * spanPx : originPx + frac * spanPx;
}

/**
 * Convert physical quantity value directly to SVG pixel coordinate.
 */
export function valueToPixel(value, qMin, qMax, originPx, spanPx, invert = false) {
  const range = qMax - qMin;
  if (!Number.isFinite(range) || Math.abs(range) <= EPSILON) {
    return originPx;
  }
  const frac = (value - qMin) / range;
  return invert ? originPx + spanPx - frac * spanPx : originPx + frac * spanPx;
}

/**
 * Inverse cursor readout: convert SVG pixel coordinate back into physical axis value.
 */
export function pixelToValue(px, qMin, qMax, originPx, spanPx, invert = false) {
  if (!Number.isFinite(spanPx) || Math.abs(spanPx) <= EPSILON) {
    return qMin;
  }
  const frac = invert ? (originPx + spanPx - px) / spanPx : (px - originPx) / spanPx;
  return roundClean(qMin + frac * (qMax - qMin), 4);
}

/**
 * Check whether a single student-plotted point matches a target data point
 * within +/- toleranceSmallSquares along both axes.
 */
export function isPointWithinSmallSquareTolerance(
  point,
  target,
  {
    xMin = 0,
    xSmallStep = 0.05,
    yMin = 0,
    ySmallStep = 0.05,
    toleranceSmallSquares = 0.5,
  } = {}
) {
  if (!point || !target) return false;
  const pxSq = valueToSmallSquares(point.x, xMin, xSmallStep);
  const txSq = valueToSmallSquares(target.x, xMin, xSmallStep);
  const pySq = valueToSmallSquares(point.y, yMin, ySmallStep);
  const tySq = valueToSmallSquares(target.y, yMin, ySmallStep);

  return (
    Math.abs(pxSq - txSq) <= toleranceSmallSquares + EPSILON &&
    Math.abs(pySq - tySq) <= toleranceSmallSquares + EPSILON
  );
}

/**
 * Evaluate a student's interactive Edexcel exam-grid plot against target rows
 * and optional anomaly handling requirement.
 */
export function evaluateStudentPlot({
  plottedPoints = [],
  targets = [],
  xAxis = { min: 0, smallStep: 0.05 },
  yAxis = { min: 0, smallStep: 0.05 },
  toleranceSmallSquares = 0.5,
  hasAnomaly = false,
  anomalyCircled = false,
}) {
  const safePlotted = Array.isArray(plottedPoints) ? plottedPoints : [];
  const safeTargets = Array.isArray(targets) ? targets : [];
  const tolOpts = {
    xMin: xAxis.min ?? 0,
    xSmallStep: xAxis.smallStep ?? 0.05,
    yMin: yAxis.min ?? 0,
    ySmallStep: yAxis.smallStep ?? 0.05,
    toleranceSmallSquares,
  };

  const matchedTargetIndices = [];
  const unmatchedTargetIndices = [];

  safeTargets.forEach((target, idx) => {
    const matched = safePlotted.some((pt) =>
      isPointWithinSmallSquareTolerance(pt, target, tolOpts)
    );
    if (matched) {
      matchedTargetIndices.push(idx);
    } else {
      unmatchedTargetIndices.push(idx);
    }
  });

  const matchedPointFlags = safePlotted.map((pt) =>
    safeTargets.some((target) => isPointWithinSmallSquareTolerance(pt, target, tolOpts))
  );

  const matchedCount = matchedTargetIndices.length;
  const targetCount = safeTargets.length;
  const anomalyMark = hasAnomaly ? (anomalyCircled ? 1 : 0) : 0;
  const totalMarks = targetCount + (hasAnomaly ? 1 : 0);
  const earnedMarks = matchedCount + anomalyMark;

  return {
    matchedTargetIndices,
    unmatchedTargetIndices,
    matchedPointFlags,
    matchedCount,
    targetCount,
    anomalyCircled: Boolean(anomalyCircled),
    earnedMarks,
    totalMarks,
    isFullMarks: earnedMarks === totalMarks && totalMarks > 0,
  };
}
