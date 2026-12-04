/**
 * rampLabPhysics.js
 * Pure, deterministic, framework-free kinematics engine for the Spec 1.5
 * Ramp & Motion Lab prototype (/dev/ramp-lab).
 *
 * ADR-0005 boundary:
 * - Internal motion integration uses uniform-acceleration kinematics only.
 * - Never exposes forces, friction, drag, frequency, Hz, or ticker-timer terms.
 * - Student-facing outputs map strictly to v = s / t, a = (v - u) / t,
 *   v^2 = u^2 + 2as, and v-t triangle area 1/2 * b * h.
 */

export const RAMP_LENGTH_M = 1.2;
export const DEFAULT_CARD_LENGTH_M = 0.1;

export const RAMP_HEIGHT_PRESETS_M = Object.freeze([0.1, 0.15, 0.2, 0.25, 0.3]);
export const TRACK_DISTANCE_PRESETS_M = Object.freeze([0.4, 0.6, 0.8, 1.0, 1.2]);

export const CONTROL_VARIABLES_BASE = Object.freeze([
  'Release from rest at the same starting fiducial mark',
  'Same toy car on every run',
  'Same ramp surface throughout',
]);

// Smooth runway kinematic scaling factor (m/s^2) calibrated so preset timings
// sit realistically between 0.7 s and 2.4 s for classroom intuition.
const SMOOTH_RUNWAY_SCALE_MS2 = 5.4;
const EPSILON = 1e-9;

export function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value, decimals = 2) {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Deterministic PRNG (Mulberry32) returning a float in [0, 1).
 */
export function seededUnitRandom(seed) {
  let state = (Math.floor(Number(seed) || 1) | 0) + 0x6d2b79f5;
  state = Math.imul(state ^ (state >>> 15), state | 1);
  state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
  return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
}

/**
 * Compute uniform acceleration a (m/s^2) along a smooth runway of length L
 * raised to vertical height h (m).
 */
export function computeAcceleration(rampHeightM, rampLengthM = RAMP_LENGTH_M) {
  const safeL = Number.isFinite(rampLengthM) && rampLengthM > EPSILON ? rampLengthM : RAMP_LENGTH_M;
  const safeH = clamp(Number(rampHeightM), 0.02, safeL * 0.85);
  const ratio = safeH / safeL;
  return roundTo(SMOOTH_RUNWAY_SCALE_MS2 * ratio, 4);
}

/**
 * Compute ramp slope angle in degrees from vertical height h and runway length L.
 */
export function computeRampAngleDeg(rampHeightM, rampLengthM = RAMP_LENGTH_M) {
  const safeL = Number.isFinite(rampLengthM) && rampLengthM > EPSILON ? rampLengthM : RAMP_LENGTH_M;
  const ratio = clamp(Number(rampHeightM) / safeL, 0.01, 0.85);
  return roundTo((Math.asin(ratio) * 180) / Math.PI, 2);
}

/**
 * Compute ideal uniform-acceleration run from rest (u = 0) over track distanceM.
 * Consistent with: averageSpeed = s / t, finalSpeed = a * t, gatePassageTime = L_card / v_final.
 */
export function computeIdealRun(distanceM, acceleration, cardLengthM = DEFAULT_CARD_LENGTH_M) {
  const safeDist = clamp(Number(distanceM), 0.05, 5.0);
  const safeAcc = Number.isFinite(acceleration) && acceleration > EPSILON ? acceleration : 0.45;
  const safeCard = clamp(Number(cardLengthM), 0.02, 0.3);

  const totalTimeS = Math.sqrt((2 * safeDist) / safeAcc);
  const averageSpeedMs = safeDist / totalTimeS;
  const finalSpeedMs = safeAcc * totalTimeS;
  const gatePassageTimeS = safeCard / finalSpeedMs;

  return {
    totalTimeS: roundTo(totalTimeS, 4),
    averageSpeedMs: roundTo(averageSpeedMs, 4),
    finalSpeedMs: roundTo(finalSpeedMs, 4),
    gatePassageTimeS: roundTo(gatePassageTimeS, 4),
  };
}

/**
 * Sample synchronized { t, s, v } telemetry points across a run for live
 * animation and d-t / v-t graph plotting.
 */
export function sampleRunTelemetry(distanceM, acceleration, steps = 40) {
  const safeSteps = clamp(Math.floor(Number(steps) || 40), 4, 200);
  const safeAcc = Number.isFinite(acceleration) && acceleration > EPSILON ? acceleration : 0.45;
  const ideal = computeIdealRun(distanceM, safeAcc);
  const points = [];

  for (let i = 0; i <= safeSteps; i += 1) {
    const ratio = i / safeSteps;
    const t = ideal.totalTimeS * ratio;
    const s = Math.min(distanceM, 0.5 * safeAcc * t * t);
    const v = safeAcc * t;
    points.push({
      t: roundTo(t, 4),
      s: roundTo(s, 4),
      v: roundTo(v, 4),
    });
  }

  return points;
}

/**
 * Evaluate exact car position s (m) and speed v (m/s) at elapsed time tS.
 */
export function sampleInstantMotion(distanceM, acceleration, elapsedS) {
  const safeAcc = Number.isFinite(acceleration) && acceleration > EPSILON ? acceleration : 0.45;
  const ideal = computeIdealRun(distanceM, safeAcc);
  const tClamped = clamp(Number(elapsedS) || 0, 0, ideal.totalTimeS);
  const isFinished = tClamped >= ideal.totalTimeS - 1e-6;
  const s = isFinished ? distanceM : Math.min(distanceM, 0.5 * safeAcc * tClamped * tClamped);
  const v = isFinished ? ideal.finalSpeedMs : safeAcc * tClamped;

  return {
    t: roundTo(tClamped, 4),
    s: roundTo(s, 4),
    v: roundTo(v, 4),
    progress: ideal.totalTimeS > EPSILON ? clamp(tClamped / ideal.totalTimeS, 0, 1) : 0,
    totalTimeS: ideal.totalTimeS,
    isFinished,
  };
}

/**
 * Simulate a single timed trial deterministically from a seed.
 * - "stopwatch": reaction-time jitter within +/- 0.14 s (2 d.p.); optional
 *   specific-cause anomaly (+0.55 s late stop or -0.40 s early stop).
 * - "light_gates": electronic precision within +/- 0.004 s (3 d.p.).
 */
export function simulateTrialTiming({
  idealTimeS,
  timingMode = 'stopwatch',
  seed = 1,
  injectAnomaly = false,
}) {
  const safeIdeal = Math.max(0.15, Number(idealTimeS) || 1.0);
  const mode = timingMode === 'light_gates' ? 'light_gates' : 'stopwatch';

  const u1 = seededUnitRandom(seed * 7919 + 13);
  const u2 = seededUnitRandom(seed * 104729 + 37);
  const triangular = u1 + u2 - 1; // symmetric in (-1, 1)

  if (mode === 'light_gates') {
    const jitter = triangular * 0.004;
    const timeS = roundTo(Math.max(0.05, safeIdeal + jitter), 3);
    return {
      timeS,
      isInjectedAnomaly: false,
      causeTag: null,
      decimals: 3,
    };
  }

  if (injectAnomaly) {
    const useEarlyStop = safeIdeal > 0.95 && u1 < 0.45;
    const offset = useEarlyStop ? -0.4 : 0.55;
    const causeTag = useEarlyStop ? 'Stopped stopwatch early' : 'Stopped stopwatch late';
    const timeS = roundTo(Math.max(0.12, safeIdeal + offset), 2);
    return {
      timeS,
      isInjectedAnomaly: true,
      causeTag,
      decimals: 2,
    };
  }

  const jitter = triangular * 0.14;
  const timeS = roundTo(Math.max(0.1, safeIdeal + jitter), 2);
  return {
    timeS,
    isInjectedAnomaly: false,
    causeTag: null,
    decimals: 2,
  };
}

function medianOf(values) {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Compute Edexcel-format row statistics for a multi-trial row.
 * Excludes any circled/omitted indices from mean time, average speed,
 * final speed, acceleration, and constant-ratio s / t^2.
 */
export function computeTrialRowStats(
  trials = [],
  excludedIndices = [],
  distanceM = 0.8,
  timingMode = 'stopwatch',
  cardLengthM = DEFAULT_CARD_LENGTH_M
) {
  const safeTrials = Array.isArray(trials) ? trials : [];
  const excludedSet = new Set(Array.isArray(excludedIndices) ? excludedIndices : []);
  const decimals = timingMode === 'light_gates' ? 3 : 2;
  const safeDist = Math.max(0.05, Number(distanceM) || 0.8);
  const safeCard = clamp(Number(cardLengthM) || DEFAULT_CARD_LENGTH_M, 0.02, 0.3);

  const numericEntries = safeTrials
    .map((item, index) => {
      const value = typeof item === 'number' ? item : Number(item?.timeS);
      return Number.isFinite(value) && value > 0 ? { index, value } : null;
    })
    .filter(Boolean);

  // Suggest anomalies when >= 3 trials are present
  const suggestedAnomalyIndices = [];
  if (numericEntries.length >= 3) {
    const med = medianOf(numericEntries.map((e) => e.value));
    const threshold =
      timingMode === 'light_gates'
        ? Math.max(0.025, med * 0.04)
        : Math.max(0.22, med * 0.16);
    for (const entry of numericEntries) {
      if (Math.abs(entry.value - med) > threshold) {
        suggestedAnomalyIndices.push(entry.index);
      }
    }
  }

  const included = numericEntries.filter((entry) => !excludedSet.has(entry.index));
  const excludedCount = numericEntries.length - included.length;

  if (included.length === 0) {
    return {
      decimals,
      totalCount: numericEntries.length,
      validCount: 0,
      excludedCount,
      meanTimeS: null,
      averageSpeedMs: null,
      finalSpeedMs: null,
      gatePassageTimeS: null,
      accelerationMs2: null,
      sOverT2: null,
      suggestedAnomalyIndices,
    };
  }

  const rawMean = included.reduce((sum, e) => sum + e.value, 0) / included.length;
  const meanTimeS = roundTo(rawMean, decimals);
  const averageSpeedMs = roundTo(safeDist / rawMean, 2);
  const finalSpeedMs = roundTo((2 * safeDist) / rawMean, 2);
  const gatePassageTimeS =
    finalSpeedMs > EPSILON ? roundTo(safeCard / ((2 * safeDist) / rawMean), 3) : null;
  const accelerationMs2 = roundTo(((2 * safeDist) / rawMean) / rawMean, 2);
  const sOverT2 = roundTo(safeDist / (rawMean * rawMean), 2);

  return {
    decimals,
    totalCount: numericEntries.length,
    validCount: included.length,
    excludedCount,
    meanTimeS,
    averageSpeedMs,
    finalSpeedMs,
    gatePassageTimeS,
    accelerationMs2,
    sOverT2,
    suggestedAnomalyIndices,
  };
}

function niceAxisCeiling(maxValue, step, minValue) {
  const safeMax = Number.isFinite(maxValue) ? maxValue : minValue;
  return roundTo(Math.max(minValue, Math.ceil((safeMax + EPSILON) / step) * step), 2);
}

/**
 * Build synchronized Graph <-> Results Table markers, smooth outlier-resistant
 * best-fit curve/line, and dynamic axis bounds so off-curve anomalies are always
 * visible and tappable for exam-style circling.
 */
export function buildGraphPlotModel({
  rows = [],
  ivMode = 'height',
  activeIvValue = 0.2,
  trackDistanceM = 0.8,
  timingMode = 'stopwatch',
  cardLengthM = DEFAULT_CARD_LENGTH_M,
  idealRun = null,
  acceleration = 0.9,
}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const rowMeanMarkers = [];
  const anomalyMarkers = [];
  const consistentAccSamples = [];

  let maxObservedT = idealRun?.totalTimeS || 1.2;
  let maxObservedD = ivMode === 'distance' ? 1.2 : trackDistanceM;
  let maxObservedV = idealRun?.finalSpeedMs || 1.4;
  let activeConsistentAcc = null;

  for (const row of safeRows) {
    if (!row || !Array.isArray(row.trials) || row.trials.length === 0) continue;

    const isActiveRow = Math.abs(row.ivValue - activeIvValue) < 1e-4;
    const rowDist = ivMode === 'distance' ? row.ivValue : trackDistanceM;
    const excludedArr = Array.isArray(row.excludedIndices) ? row.excludedIndices : [];
    const stats = computeTrialRowStats(
      row.trials,
      excludedArr,
      rowDist,
      timingMode,
      cardLengthM
    );

    // Identify clear outlier indices for consistent-trend best-fit calculation
    const outlierIndexSet = new Set(excludedArr);
    const flaggedIndexSet = new Set(stats.suggestedAnomalyIndices);
    row.trials.forEach((tr, idx) => {
      if (tr?.isInjectedAnomaly || Boolean(tr?.causeTag)) {
        flaggedIndexSet.add(idx);
      }
      if (flaggedIndexSet.has(idx)) {
        outlierIndexSet.add(idx);
      }
    });

    const consistentStats = computeTrialRowStats(
      row.trials,
      Array.from(outlierIndexSet),
      rowDist,
      timingMode,
      cardLengthM
    );

    if (Number.isFinite(consistentStats.accelerationMs2) && consistentStats.accelerationMs2 > 0) {
      if (ivMode === 'distance') {
        consistentAccSamples.push(consistentStats.accelerationMs2);
      } else if (isActiveRow) {
        activeConsistentAcc = consistentStats.accelerationMs2;
      }
    }

    // Plot anomalous or circled trials as distinct off-curve x markers
    row.trials.forEach((tr, trialIdx) => {
      const timeS = Number(tr?.timeS);
      if (!Number.isFinite(timeS) || timeS <= 0) return;
      const isExcluded = excludedArr.includes(trialIdx);
      const isFlagged = flaggedIndexSet.has(trialIdx);
      if (!isExcluded && !isFlagged) return;

      const finalSpeedMs = roundTo((2 * rowDist) / timeS, 2);
      maxObservedT = Math.max(maxObservedT, timeS);
      maxObservedD = Math.max(maxObservedD, rowDist);
      maxObservedV = Math.max(maxObservedV, finalSpeedMs);

      anomalyMarkers.push({
        key: `anom-${row.ivValue.toFixed(2)}-${trialIdx}`,
        ivValue: row.ivValue,
        trialIdx,
        trialLabel: `t${trialIdx + 1}`,
        timeS: roundTo(timeS, stats.decimals),
        distanceM: roundTo(rowDist, 2),
        finalSpeedMs,
        isExcluded,
        isFlagged,
        causeTag: tr?.causeTag || 'Reading differs from repeat cluster',
        decimals: stats.decimals,
        isActiveRow,
      });
    });

    // Plot the recorded row mean as a crisp x cross marker
    if (stats.meanTimeS !== null && stats.finalSpeedMs !== null) {
      maxObservedT = Math.max(maxObservedT, stats.meanTimeS);
      maxObservedD = Math.max(maxObservedD, rowDist);
      maxObservedV = Math.max(maxObservedV, stats.finalSpeedMs);

      const hasUncircledAnomaly = Array.from(flaggedIndexSet).some(
        (idx) => !excludedArr.includes(idx)
      );

      rowMeanMarkers.push({
        key: `row-${row.ivValue.toFixed(2)}`,
        ivValue: row.ivValue,
        distanceM: roundTo(rowDist, 2),
        meanTimeS: stats.meanTimeS,
        averageSpeedMs: stats.averageSpeedMs,
        finalSpeedMs: stats.finalSpeedMs,
        accelerationMs2: stats.accelerationMs2,
        validCount: stats.validCount,
        excludedCount: stats.excludedCount,
        hasUncircledAnomaly,
        decimals: stats.decimals,
        isActiveRow,
      });
    }
  }

  // Smooth best-fit curve/line computed from consistent trend (ignoring clear outliers)
  const trendAcceleration =
    ivMode === 'distance'
      ? consistentAccSamples.length > 0
        ? roundTo(
            consistentAccSamples.reduce((sum, val) => sum + val, 0) / consistentAccSamples.length,
            3
          )
        : null
      : activeConsistentAcc;

  const bestFitCurve = [];
  if (trendAcceleration && rowMeanMarkers.length > 0) {
    const relevantTimes =
      ivMode === 'distance'
        ? rowMeanMarkers.map((m) => m.meanTimeS)
        : rowMeanMarkers.filter((m) => m.isActiveRow).map((m) => m.meanTimeS);
    const maxCurveT = Math.max(
      idealRun?.totalTimeS || 1.0,
      relevantTimes.length > 0 ? Math.max(...relevantTimes) : 0
    );
    const steps = 36;
    for (let i = 0; i <= steps; i += 1) {
      const t = (maxCurveT * i) / steps;
      const s = 0.5 * trendAcceleration * t * t;
      const v = trendAcceleration * t;
      maxObservedD = Math.max(maxObservedD, Math.min(s, ivMode === 'distance' ? 1.35 : trackDistanceM * 1.15));
      maxObservedV = Math.max(maxObservedV, v);
      bestFitCurve.push({
        t: roundTo(t, 4),
        s: roundTo(s, 4),
        v: roundTo(v, 4),
      });
    }
  }

  return {
    rowMeanMarkers,
    anomalyMarkers,
    trendAcceleration: trendAcceleration ?? roundTo(acceleration, 2),
    bestFitCurve,
    axisBounds: {
      tMax: niceAxisCeiling(maxObservedT * 1.08, 0.25, 1.0),
      dMax: niceAxisCeiling(maxObservedD * 1.08, 0.2, 0.6),
      vMax: niceAxisCeiling(maxObservedV * 1.12, 0.5, 1.2),
    },
  };
}

/**
 * Build a structured VMR (Vary, Measure, Repeat) context payload for InteractiveTutor,
 * including a strictly validated LearningContext.interactive_state object matching
 * backend/chapter_context.py (`extra="forbid"`, finite numbers only).
 */
export function buildVmrTutorContext(state = {}) {
  const ivMode = state.ivMode === 'distance' ? 'distance' : 'height';
  const timingMode = state.timingMode === 'light_gates' ? 'light_gates' : 'stopwatch';
  const activeGraph = state.activeGraph === 'v-t' ? 'v-t' : 'd-t';
  const rampHeightM = clamp(Number(state.rampHeightM) || 0.2, 0.1, 0.3);
  const trackDistanceM = clamp(Number(state.trackDistanceM) || 0.8, 0.4, 1.2);
  const rampLengthM = Number(state.rampLengthM) || RAMP_LENGTH_M;
  const cardLengthM = clamp(Number(state.cardLengthM) || DEFAULT_CARD_LENGTH_M, 0.02, 0.3);

  const ivLabel =
    ivMode === 'height'
      ? `Ramp height h (${RAMP_HEIGHT_PRESETS_M.map((v) => v.toFixed(2)).join(', ')} m)`
      : `Track distance s (${TRACK_DISTANCE_PRESETS_M.map((v) => v.toFixed(2)).join(', ')} m)`;

  const dvLabel =
    timingMode === 'light_gates'
      ? 'Gate time and transit time (s), final speed v (m/s), and acceleration a (m/s^2)'
      : 'Time taken t (s), average speed v = s / t (m/s), and acceleration a (m/s^2)';

  const controls = [
    ...CONTROL_VARIABLES_BASE,
    ivMode === 'height'
      ? `Constant track distance s = ${trackDistanceM.toFixed(2)} m`
      : `Constant ramp height h = ${rampHeightM.toFixed(2)} m`,
  ];

  const rawRows = Array.isArray(state.rows) ? state.rows : [];
  const recordedRows = [];
  const flaggedAnomalies = [];
  const flatTrials = [];

  for (const row of rawRows) {
    if (!row || !Array.isArray(row.trials) || row.trials.length === 0) continue;
    const rowDistance = ivMode === 'distance' ? row.ivValue : trackDistanceM;
    const stats = computeTrialRowStats(
      row.trials,
      row.excludedIndices || [],
      rowDistance,
      timingMode,
      cardLengthM
    );

    recordedRows.push({
      ivValue: row.ivValue,
      distanceM: rowDistance,
      trials: row.trials.map((t) => roundTo(Number(t.timeS), stats.decimals)),
      excludedIndices: [...(row.excludedIndices || [])],
      meanTimeS: stats.meanTimeS,
      averageSpeedMs: stats.averageSpeedMs,
      accelerationMs2: stats.accelerationMs2,
      sOverT2: stats.sOverT2,
    });

    row.trials.forEach((tr, idx) => {
      const isExcluded = (row.excludedIndices || []).includes(idx);
      const isSuggested = stats.suggestedAnomalyIndices.includes(idx);
      if (isExcluded || isSuggested || tr.causeTag) {
        flaggedAnomalies.push({
          ivValue: row.ivValue,
          trialIndex: idx + 1,
          timeS: tr.timeS,
          excluded: isExcluded,
          causeTag: tr.causeTag || 'Reading differs noticeably from repeat cluster',
        });
      }
      if (flatTrials.length < 20 && Number.isFinite(tr.timeS) && tr.timeS > 0) {
        flatTrials.push({
          trial_number: flatTrials.length + 1,
          distance_m: roundTo(rowDistance, 2),
          time_s: roundTo(tr.timeS, 3),
          speed_mps: roundTo(rowDistance / tr.timeS, 2),
          is_anomaly: Boolean(isExcluded || isSuggested),
        });
      }
    });
  }

  const rampAngleDeg = computeRampAngleDeg(rampHeightM, rampLengthM);

  const interactiveState = {
    mode: 'practical_sim',
    spec_refs: ['1.5', '1.4', '1.6'],
    formula_ref: activeGraph === 'v-t' ? 'ch1.acceleration' : 'ch1.average_speed',
    graph: {
      graph_type: activeGraph,
    },
    practical_sim: {
      mode: 'ramp',
      object_type: 'toy_car',
      timing_method: timingMode,
      ramp_angle_deg: clamp(rampAngleDeg, 0, 89),
      distance_m: roundTo(trackDistanceM, 2),
      trials: flatTrials,
      vmr: {
        vary: ivLabel.slice(0, 160),
        measure: (
          timingMode === 'light_gates'
            ? 'Metre ruler at eye level and light gates with 0.10 m card strip'
            : 'Metre ruler at eye level with set square and handheld stopwatch'
        ).slice(0, 160),
        repeat: `${flatTrials.length} trial(s) recorded, ${flaggedAnomalies.length} anomaly flag(s), repeat 3 times and average`.slice(
          0,
          160
        ),
        control_variables: controls.map((c) => c.slice(0, 80)),
      },
    },
  };

  const suggestedPrompt =
    flaggedAnomalies.length > 0
      ? `Guide me through a Vary, Measure, Repeat debrief on my Spec 1.5 ramp investigation (${ivMode === 'height' ? 'varying ramp height' : 'varying track distance'} with ${timingMode === 'light_gates' ? 'light gates' : 'a stopwatch'}), including how to handle my flagged anomaly.`
      : `Guide me through a Vary, Measure, Repeat (VMR) debrief for my Spec 1.5 ramp practical using ${timingMode === 'light_gates' ? 'light gates and a 0.10 m card strip' : 'a metre ruler and stopwatch'}.`;

  return {
    iv: ivLabel,
    dv: dvLabel,
    controls,
    timingMode,
    activeGraph,
    recordedRows,
    flaggedAnomalies,
    interactiveState,
    suggestedPrompt,
  };
}
