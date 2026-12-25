/**
 * kinematicsMath.js — Pure, zero-dependency kinematics engine for Chapter 1
 * touchable d-t / v-t oscilloscope graphs and strict InteractiveState builders.
 *
 * Covers Edexcel 4PH1 & 4XPH1 specs 1.3-1.10:
 *   - Piecewise linear d-t and v-t evaluation & synchronization
 *   - Gradient caliper math (rise / run) with safe zero-width guards
 *   - Exact v-t area decomposition into rectangle + triangle sub-regions
 *   - Drag-to-match motion story evaluation
 *   - Fail-closed LearningContext.interactive_state payload builder matching
 *     backend/chapter_context.py (`extra="forbid"`, `allow_inf_nan=False`)
 */

const EPSILON = 1e-9;

export const ALLOWED_FORMULA_REFS = Object.freeze([
  'ch1.average_speed',
  'ch1.acceleration',
  'ch1.uniform_acceleration',
  'ch1.dt_gradient',
  'ch1.vt_gradient',
  'ch1.vt_area',
]);

const FORMULA_REF_SET = new Set(ALLOWED_FORMULA_REFS);

export function roundTo(value, decimals = 2) {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Generate clean, uniform axis ticks from 0 to maxVal without awkward decimals
 * (e.g. maxVal = 3 -> [0, 0.5, 1, 1.5, 2, 2.5, 3] instead of [0, 0.8, 1.5, 2.3, 3]).
 */
export function buildCleanAxisTicks(maxVal, preferredIntervals = 4) {
  if (!Number.isFinite(maxVal) || maxVal <= 0) return [0];
  const niceSteps = [0.25, 0.5, 1, 2, 2.5, 3, 4, 5, 10, 20, 25, 50, 100];
  let bestStep = null;
  let bestScore = Infinity;
  for (const step of niceSteps) {
    const count = maxVal / step;
    if (Math.abs(count - Math.round(count)) > 1e-6) continue;
    const n = Math.round(count);
    if (n < 3 || n > 6) continue;
    const score = Math.abs(n - preferredIntervals);
    if (score < bestScore) {
      bestScore = score;
      bestStep = step;
    }
  }
  const step = bestStep ?? maxVal / Math.max(1, preferredIntervals);
  const count = Math.round(maxVal / step);
  const out = [];
  for (let i = 0; i <= count; i += 1) {
    out.push(roundTo(step * i, 2));
  }
  return out;
}

/**
 * Evaluate a piecewise-linear curve defined by sorted vertices [{ t, y }].
 * Supports one-sided limits (`side: 'left' | 'right'`) at vertical step jumps.
 */
export function evaluatePiecewise(points, t, { side = 'left' } = {}) {
  if (!Array.isArray(points) || points.length === 0) return 0;
  if (points.length === 1) return Number.isFinite(points[0].y) ? points[0].y : 0;

  const tClamped = clamp(t, points[0].t, points[points.length - 1].t);
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const span = b.t - a.t;
    if (Math.abs(span) < EPSILON) continue;
    const inRange =
      side === 'right'
        ? tClamped >= a.t - EPSILON && tClamped < b.t - EPSILON
        : tClamped >= a.t - EPSILON && tClamped <= b.t + EPSILON;
    if (inRange) {
      return a.y + ((tClamped - a.t) / span) * (b.y - a.y);
    }
  }
  return points[points.length - 1].y;
}

/**
 * Compute instantaneous gradient (dy / dt) of a piecewise-linear curve at time t.
 */
export function evaluatePiecewiseGradient(points, t) {
  if (!Array.isArray(points) || points.length < 2) return 0;
  const tMin = points[0].t;
  const tMax = points[points.length - 1].t;
  const tClamped = clamp(t, tMin, tMax);

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const isLast = i === points.length - 2;
    if (
      tClamped >= a.t - EPSILON &&
      (isLast ? tClamped <= b.t + EPSILON : tClamped < b.t - EPSILON)
    ) {
      const dt = b.t - a.t;
      if (Math.abs(dt) < EPSILON) return 0;
      return (b.y - a.y) / dt;
    }
  }
  const lastA = points[points.length - 2];
  const lastB = points[points.length - 1];
  const dt = lastB.t - lastA.t;
  return Math.abs(dt) < EPSILON ? 0 : (lastB.y - lastA.y) / dt;
}

/**
 * Integrate a piecewise-linear v-t curve from t=points[0].t up to t,
 * producing exact cumulative distance s(t) assuming v(t) >= 0.
 */
export function integratePiecewiseVT(vtPoints, t, initialDistance = 0) {
  if (!Array.isArray(vtPoints) || vtPoints.length < 2) return initialDistance;
  const tStart = vtPoints[0].t;
  const tEnd = clamp(t, tStart, vtPoints[vtPoints.length - 1].t);

  let area = initialDistance;
  for (let i = 0; i < vtPoints.length - 1; i += 1) {
    const a = vtPoints[i];
    const b = vtPoints[i + 1];
    if (tEnd <= a.t + EPSILON) break;
    const segEnd = Math.min(tEnd, b.t);
    const dt = segEnd - a.t;
    if (dt <= EPSILON) continue;
    const vStart = a.y;
    const vEnd = evaluatePiecewise([a, b], segEnd);
    area += 0.5 * (vStart + vEnd) * dt;
  }
  return area;
}

/**
 * Sample a smooth d-t curve from a piecewise-linear v-t curve (exact quadratic arcs
 * on accelerating segments, linear on constant-velocity segments).
 */
export function sampleDTFromVT(vtPoints, stepCount = 60, initialDistance = 0) {
  if (!Array.isArray(vtPoints) || vtPoints.length < 2) return [];
  const tMin = vtPoints[0].t;
  const tMax = vtPoints[vtPoints.length - 1].t;
  const steps = Math.max(2, Math.floor(stepCount));
  const out = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = tMin + ((tMax - tMin) * i) / steps;
    out.push({
      t: roundTo(t, 4),
      y: roundTo(integratePiecewiseVT(vtPoints, t, initialDistance), 4),
    });
  }
  return out;
}

/**
 * Compute gradient caliper telemetry between two points on a graph.
 */
export function computeCaliperGradient(p1, p2) {
  if (!p1 || !p2 || !Number.isFinite(p1.t) || !Number.isFinite(p2.t)) {
    return { p1: { t: 0, y: 0 }, p2: { t: 0, y: 0 }, deltaT: 0, deltaY: 0, gradient: null, isValid: false };
  }
  const ordered = p1.t <= p2.t ? [p1, p2] : [p2, p1];
  const [start, end] = ordered;
  const deltaT = roundTo(end.t - start.t, 4);
  const deltaY = roundTo(end.y - start.y, 4);
  if (Math.abs(deltaT) < EPSILON) {
    return {
      p1: { t: roundTo(start.t, 3), y: roundTo(start.y, 3) },
      p2: { t: roundTo(end.t, 3), y: roundTo(end.y, 3) },
      deltaT: 0, deltaY, gradient: null, isValid: false,
    };
  }
  const gradient = roundTo(deltaY / deltaT, 3);
  return {
    p1: { t: roundTo(start.t, 3), y: roundTo(start.y, 3) },
    p2: { t: roundTo(end.t, 3), y: roundTo(end.y, 3) },
    deltaT: roundTo(deltaT, 3), deltaY: roundTo(deltaY, 3), gradient, isValid: true,
  };
}

/**
 * Decompose the area between a piecewise-linear v-t graph and the time axis
 * over [tStart, tEnd] into exact rectangle + triangle sub-regions.
 */
export function computeVTAreaDecomposition(vtPoints, rawStart, rawEnd) {
  if (!Array.isArray(vtPoints) || vtPoints.length < 2) {
    return { tStart: 0, tEnd: 0, totalArea: 0, rectangleArea: 0, triangleArea: 0, shape: 'rectangle', pieces: [] };
  }

  const tMin = vtPoints[0].t;
  const tMax = vtPoints[vtPoints.length - 1].t;
  const tStart = clamp(Math.min(rawStart, rawEnd), tMin, tMax);
  const tEnd = clamp(Math.max(rawStart, rawEnd), tMin, tMax);

  if (tEnd - tStart <= EPSILON) {
    return {
      tStart: roundTo(tStart, 3), tEnd: roundTo(tEnd, 3),
      totalArea: 0, rectangleArea: 0, triangleArea: 0, shape: 'rectangle', pieces: [],
    };
  }

  // Collect deduplicated interval breakpoints strictly inside (tStart, tEnd)
  const knots = [tStart];
  for (const pt of vtPoints) {
    if (
      pt.t > tStart + EPSILON &&
      pt.t < tEnd - EPSILON &&
      pt.t - knots[knots.length - 1] > EPSILON
    ) {
      knots.push(pt.t);
    }
  }
  knots.push(tEnd);

  let rectangleArea = 0;
  let triangleArea = 0;
  const pieces = [];

  for (let i = 0; i < knots.length - 1; i += 1) {
    const a = knots[i];
    const b = knots[i + 1];
    const dt = b - a;
    if (dt <= EPSILON) continue;

    const vA = evaluatePiecewise(vtPoints, a, { side: 'right' });
    const vB = evaluatePiecewise(vtPoints, b, { side: 'left' });
    const vBase = Math.min(vA, vB);
    const vDiff = Math.abs(vB - vA);

    const rect = vBase * dt;
    const tri = 0.5 * vDiff * dt;
    const segTotal = rect + tri;

    rectangleArea += rect;
    triangleArea += tri;

    let segShape = 'rectangle';
    if (Math.abs(vBase) < EPSILON && vDiff > EPSILON) {
      segShape = 'triangle';
    } else if (vDiff > EPSILON && Math.abs(vBase) >= EPSILON) {
      segShape = 'trapezium';
    }

    pieces.push({
      tStart: roundTo(a, 3), tEnd: roundTo(b, 3), dt: roundTo(dt, 3),
      vStart: roundTo(vA, 3), vEnd: roundTo(vB, 3), vBase: roundTo(vBase, 3), vPeak: roundTo(Math.max(vA, vB), 3),
      rectangleArea: roundTo(rect, 3), triangleArea: roundTo(tri, 3), area: roundTo(segTotal, 3), shape: segShape,
    });
  }

  let overallShape = 'composite';
  if (pieces.length === 1) overallShape = pieces[0].shape;
  else if (triangleArea <= EPSILON) overallShape = 'rectangle';
  else if (rectangleArea <= EPSILON) overallShape = 'triangle';

  return {
    tStart: roundTo(tStart, 3), tEnd: roundTo(tEnd, 3),
    totalArea: roundTo(rectangleArea + triangleArea, 3),
    rectangleArea: roundTo(rectangleArea, 3), triangleArea: roundTo(triangleArea, 3),
    shape: overallShape, pieces,
  };
}

/**
 * Evaluate drag-to-match motion story answers against segment truth map.
 */
export function evaluateMotionStoryMatches(assignments, segments) {
  const total = Array.isArray(segments) ? segments.length : 0;
  if (total === 0) {
    return { matchedCount: 0, total: 0, allMatched: false, bySegment: {} };
  }
  let matchedCount = 0;
  const bySegment = {};
  for (const seg of segments) {
    const picked = assignments?.[seg.id] || null;
    const isCorrect = picked === seg.expectedStoryId;
    if (isCorrect) matchedCount += 1;
    bySegment[seg.id] = {
      picked,
      expected: seg.expectedStoryId,
      isCorrect,
    };
  }
  return {
    matchedCount,
    total,
    allMatched: matchedCount === total,
    bySegment,
  };
}

/**
 * Compute uniform acceleration equation v² = u² + 2as check values.
 */
export function computeUniformAcceleration({ u, v, a, s }) {
  const lhs = roundTo(v * v, 4);
  const rhs = roundTo(u * u + 2 * a * s, 4);
  return {
    vSquared: lhs,
    uSquaredPlus2as: rhs,
    difference: roundTo(Math.abs(lhs - rhs), 4),
    isConsistent: Math.abs(lhs - rhs) < 0.05,
  };
}

/**
 * Build a strictly validated LearningContext.interactive_state payload that matches
 * backend/chapter_context.py (`extra="forbid"`, `allow_inf_nan=False`, allowlisted formula_ref).
 */
export function buildSafeInteractiveState({
  blockId = null,
  blockSlug = null,
  specRefs = [],
  mode = 'lesson',
  formulaRef = null,
  graph = null,
  selfCheck = null,
} = {}) {
  const allowedModes = new Set(['lesson', 'graph', 'self_check', 'practical_sim']);
  const safeMode = allowedModes.has(mode) ? mode : 'lesson';

  const payload = {
    mode: safeMode,
  };

  if (typeof blockId === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(blockId.trim())) {
    payload.block_id = blockId.trim();
  }
  if (typeof blockSlug === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(blockSlug.trim())) {
    payload.block_slug = blockSlug.trim();
  }
  if (Array.isArray(specRefs) && specRefs.length > 0) {
    const validSpecs = [];
    for (const raw of specRefs) {
      const s = String(raw || '').trim();
      if (/^\d{1,2}\.\d{1,2}[A-Za-z]?$/.test(s) && !validSpecs.includes(s)) {
        validSpecs.push(s);
      }
    }
    if (validSpecs.length > 0) {
      payload.spec_refs = validSpecs.slice(0, 12);
    }
  }
  if (typeof formulaRef === 'string') {
    const normalized = formulaRef.trim().toLowerCase();
    if (FORMULA_REF_SET.has(normalized)) {
      payload.formula_ref = normalized;
    }
  }

  if (graph && typeof graph === 'object') {
    const validGraphTypes = new Set(['d-t', 'v-t', 'synced']);
    const safeGraph = {
      graph_type: validGraphTypes.has(graph.graphType) ? graph.graphType : 'd-t',
    };
    if (Number.isFinite(graph.t) && graph.t >= 0) {
      safeGraph.t = roundTo(clamp(graph.t, 0, 100000), 3);
    }
    if (graph.caliper && graph.caliper.p1 && graph.caliper.p2) {
      const c = computeCaliperGradient(graph.caliper.p1, graph.caliper.p2);
      safeGraph.caliper = {
        p1: { t: clamp(c.p1.t, 0, 100000), y: clamp(c.p1.y, -1000000, 1000000) },
        p2: { t: clamp(c.p2.t, 0, 100000), y: clamp(c.p2.y, -1000000, 1000000) },
        delta_t: c.deltaT,
        delta_y: c.deltaY,
        ...(c.gradient !== null ? { gradient: c.gradient } : {}),
      };
    }
    if (
      graph.shadedArea &&
      Number.isFinite(graph.shadedArea.tStart) &&
      Number.isFinite(graph.shadedArea.tEnd)
    ) {
      const tStart = roundTo(clamp(Math.min(graph.shadedArea.tStart, graph.shadedArea.tEnd), 0, 100000), 3);
      const tEnd = roundTo(clamp(Math.max(graph.shadedArea.tStart, graph.shadedArea.tEnd), 0, 100000), 3);
      const validShapes = new Set(['rectangle', 'triangle', 'trapezium', 'composite']);
      safeGraph.shaded_area = {
        t_start: tStart,
        t_end: tEnd,
        ...(Number.isFinite(graph.shadedArea.area) ? { area: roundTo(graph.shadedArea.area, 3) } : {}),
        ...(validShapes.has(graph.shadedArea.shape) ? { shape: graph.shadedArea.shape } : {}),
      };
    }
    if (graph.motionStory && typeof graph.motionStory === 'object') {
      const ms = {};
      if (typeof graph.motionStory.storyId === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(graph.motionStory.storyId)) {
        ms.story_id = graph.motionStory.storyId;
      }
      if (typeof graph.motionStory.matched === 'boolean') {
        ms.matched = graph.motionStory.matched;
      }
      if (Number.isInteger(graph.motionStory.attempts) && graph.motionStory.attempts >= 0) {
        ms.attempts = Math.min(100, graph.motionStory.attempts);
      }
      if (typeof graph.motionStory.selectedSegment === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(graph.motionStory.selectedSegment)) {
        ms.selected_segment = graph.motionStory.selectedSegment;
      }
      if (Object.keys(ms).length > 0) {
        safeGraph.motion_story = ms;
      }
    }
    payload.graph = safeGraph;
  }

  if (selfCheck && typeof selfCheck === 'object') {
    const sc = {};
    if (Number.isInteger(selfCheck.questionIndex) && selfCheck.questionIndex >= 0) {
      sc.question_index = Math.min(200, selfCheck.questionIndex);
    }
    if (typeof selfCheck.questionId === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(selfCheck.questionId)) {
      sc.question_id = selfCheck.questionId;
    }
    if (Number.isInteger(selfCheck.maxScore) && selfCheck.maxScore >= 1) {
      sc.max_score = Math.min(200, selfCheck.maxScore);
    }
    if (Number.isInteger(selfCheck.score) && selfCheck.score >= 0) {
      sc.score = sc.max_score ? Math.min(sc.max_score, selfCheck.score) : Math.min(200, selfCheck.score);
    }
    if (Number.isFinite(selfCheck.percent)) {
      sc.percent = roundTo(clamp(selfCheck.percent, 0, 100), 2);
    }
    if (Number.isInteger(selfCheck.attemptCount) && selfCheck.attemptCount >= 0) {
      sc.attempt_count = Math.min(50, selfCheck.attemptCount);
    }
    if (typeof selfCheck.remediationTriggered === 'boolean') {
      sc.remediation_triggered = selfCheck.remediationTriggered;
    }
    if (Object.keys(sc).length > 0) {
      payload.self_check = sc;
    }
  }

  return payload;
}

/**
 * Canonical Chapter 1 Interactive Graph Presets (Blocks 1–4)
 * Each preset mirrors the exact numbers from content/lessons/G9-T1-W1-movement-and-position-slides.md.
 */
export const CHAPTER1_GRAPH_PRESETS = Object.freeze({
  1: {
    id: 'ch1-block1-dt',
    title: 'Toy Car Journey: Distance-Time Graph',
    subtitle: 'Scrub time, drag the gradient calipers, or match each segment to its motion story.',
    defaultGraphMode: 'd-t',
    allowSyncedToggle: true,
    allowAreaShading: false,
    formulaRef: 'ch1.dt_gradient',
    specRefs: ['1.3', '1.4'],
    tMax: 10,
    dMax: 12,
    vMax: 3,
    dtPoints: [
      { id: 'P0', t: 0, y: 0, label: 'Start at origin' },
      { id: 'P1', t: 4, y: 6, label: 'Steady speed (1.5 m/s)' },
      { id: 'P2', t: 7, y: 6, label: 'Stationary (0.0 m/s)' },
      { id: 'P3', t: 10, y: 12, label: 'Faster steady speed (2.0 m/s)' },
    ],
    // Piecewise-constant v-t corresponding to the d-t slopes (exact vertical steps)
    vtPoints: [
      { id: 'V0', t: 0, y: 1.5 },
      { id: 'V1', t: 4, y: 1.5 },
      { id: 'V2', t: 4, y: 0 },
      { id: 'V3', t: 7, y: 0 },
      { id: 'V4', t: 7, y: 2.0 },
      { id: 'V5', t: 10, y: 2.0 },
    ],
    defaultCaliper: { t1: 0, t2: 4 },
    motionStory: {
      storyId: 'ch1-b1-dt-segments',
      prompt: 'Match each segment of the distance-time graph to what the toy car is doing.',
      stories: [
        { id: 'steady-15', label: 'Steady speed of 1.5 m/s' },
        { id: 'at-rest', label: 'Stationary (at rest for 3 s)' },
        { id: 'faster-20', label: 'Faster steady speed of 2.0 m/s' },
      ],
      segments: [
        { id: 'seg-0-4', label: '0 s → 4 s', tStart: 0, tEnd: 4, expectedStoryId: 'steady-15' },
        { id: 'seg-4-7', label: '4 s → 7 s', tStart: 4, tEnd: 7, expectedStoryId: 'at-rest' },
        { id: 'seg-7-10', label: '7 s → 10 s', tStart: 7, tEnd: 10, expectedStoryId: 'faster-20' },
      ],
    },
  },
  2: {
    id: 'ch1-block2-vt-accel',
    title: 'Ball Rolling Down a Slope: Acceleration',
    subtitle: 'Observe velocity rising from 1.0 m/s to 6.0 m/s in 2.5 s and measure the gradient.',
    defaultGraphMode: 'v-t',
    allowSyncedToggle: true,
    allowAreaShading: false,
    formulaRef: 'ch1.acceleration',
    specRefs: ['1.5', '1.6'],
    tMax: 4,
    dMax: 20,
    vMax: 8,
    vtPoints: [
      { id: 'V0', t: 0, y: 1.0, label: 'Initial velocity u = 1.0 m/s' },
      { id: 'V1', t: 2.5, y: 6.0, label: 'Final velocity v = 6.0 m/s' },
      { id: 'V2', t: 4.0, y: 6.0, label: 'Cruising at 6.0 m/s' },
    ],
    defaultCaliper: { t1: 0, t2: 2.5 },
    motionStory: {
      storyId: 'ch1-b2-accel-segments',
      prompt: 'Match each stage of the ball’s motion to its velocity-time segment.',
      stories: [
        { id: 'accel-2', label: 'Constant acceleration of 2.0 m/s²' },
        { id: 'constant-v', label: 'Constant velocity (zero acceleration)' },
      ],
      segments: [
        { id: 'seg-0-25', label: '0 s → 2.5 s', tStart: 0, tEnd: 2.5, expectedStoryId: 'accel-2' },
        { id: 'seg-25-4', label: '2.5 s → 4.0 s', tStart: 2.5, tEnd: 4.0, expectedStoryId: 'constant-v' },
      ],
    },
  },
  3: {
    id: 'ch1-block3-synced',
    title: 'Cyclist Journey: Synchronized d-t & v-t Graphs',
    subtitle: 'Compare gradient (acceleration) and shaded area (rectangle + triangle = distance travelled).',
    defaultGraphMode: 'synced',
    allowSyncedToggle: true,
    allowAreaShading: true,
    formulaRef: 'ch1.vt_area',
    specRefs: ['1.7', '1.8', '1.9'],
    tMax: 10,
    dMax: 80,
    vMax: 12,
    vtPoints: [
      { id: 'V0', t: 0, y: 0, label: 'Starts from rest' },
      { id: 'V1', t: 4, y: 8, label: 'Accelerates uniformly (2.0 m/s²)' },
      { id: 'V2', t: 8, y: 8, label: 'Cruises steadily at 8.0 m/s' },
      { id: 'V3', t: 10, y: 0, label: 'Decelerates to rest (−4.0 m/s²)' },
    ],
    defaultCaliper: { t1: 0, t2: 4 },
    defaultAreaRange: { tStart: 0, tEnd: 8 },
    motionStory: {
      storyId: 'ch1-b3-vt-segments',
      prompt: 'Match each velocity-time segment to the cyclist’s motion.',
      stories: [
        { id: 'speed-up', label: 'Accelerating steadily at 2.0 m/s²' },
        { id: 'cruise', label: 'Cruising at steady velocity (8.0 m/s)' },
        { id: 'brake', label: 'Decelerating to a stop (−4.0 m/s²)' },
      ],
      segments: [
        { id: 'seg-0-4', label: '0 s → 4 s', tStart: 0, tEnd: 4, expectedStoryId: 'speed-up' },
        { id: 'seg-4-8', label: '4 s → 8 s', tStart: 4, tEnd: 8, expectedStoryId: 'cruise' },
        { id: 'seg-8-10', label: '8 s → 10 s', tStart: 8, tEnd: 10, expectedStoryId: 'brake' },
      ],
    },
  },
  4: {
    id: 'ch1-block4-uniform-accel',
    title: 'Uniform Acceleration: Linking u, v, a, and s',
    subtitle: 'Cyclist accelerates uniformly from 4.0 m/s to 12.0 m/s over 80 m (10 s) at 0.80 m/s².',
    defaultGraphMode: 'synced',
    allowSyncedToggle: true,
    allowAreaShading: true,
    formulaRef: 'ch1.uniform_acceleration',
    specRefs: ['1.10'],
    tMax: 10,
    dMax: 80,
    vMax: 16,
    vtPoints: [
      { id: 'V0', t: 0, y: 4.0, label: 'u = 4.0 m/s' },
      { id: 'V1', t: 10, y: 12.0, label: 'v = 12.0 m/s' },
    ],
    defaultCaliper: { t1: 0, t2: 10 },
    defaultAreaRange: { tStart: 0, tEnd: 10 },
    motionStory: {
      storyId: 'ch1-b4-uniform',
      prompt: 'Identify the single motion rule shown across 0 s → 10 s.',
      stories: [
        { id: 'uniform-08', label: 'Uniform acceleration (0.80 m/s²), total distance 80 m' },
        { id: 'steady-8', label: 'Constant speed of 8.0 m/s throughout' },
      ],
      segments: [
        { id: 'seg-0-10', label: '0 s → 10 s', tStart: 0, tEnd: 10, expectedStoryId: 'uniform-08' },
      ],
    },
  },
});
