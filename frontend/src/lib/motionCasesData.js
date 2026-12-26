/**
 * motionCasesData.js
 * Pure, deterministic Edexcel IGCSE Physics (4PH1 / 4XPH1) Chapter 1 data
 * and math helpers for the 3-section /dev/motion-cases-demo prototype:
 *   1. Block 2 Acceleration Fade (Spec 1.6)
 *   2. Distance-Time Hybrid Card (Block 1, Spec 1.3-1.4)
 *   3. Velocity-Time Hybrid Card (Block 3, Spec 1.7-1.9)
 */

import { roundTo } from './kinematicsMath.js';

export const BLOCK2_ACCEL_EXAMPLES = Object.freeze([
  {
    id: 'i-do',
    stepLabel: 'Example 1 (I Do)',
    title: 'Starting from rest (u = 0 m/s)',
    u: 0,
    v: 5.0,
    t: 2.5,
    a: 2.0,
    tMax: 2.5,
    vMax: 6,
    tTicks: [0, 0.5, 1.0, 1.5, 2.0, 2.5],
    vTicks: [0, 1, 2, 3, 4, 5, 6],
    formula: {
      lhs: 'a',
      num: '5.0 - 0',
      den: '2.5',
      result: '2.0 m/s²',
      ariaLabel: 'a equals 5.0 minus 0 divided by 2.5 equals 2.0 metres per second squared',
    },
    trapNote: {
      showTrap: false,
      title: 'Why u = 0 looks simple:',
      body: 'When u = 0 m/s, subtracting u leaves v - 0 = 5.0 m/s. Always write v - u first so the habit holds when u is not zero.',
    },
    bullets: [
      { anchor: 'Given:', text: 'u = 0 m/s, v = 5.0 m/s, t = 2.5 s.' },
      { anchor: 'Rule (1.6):', text: 'Use a = (v - u) / t.' },
      { anchor: 'Result:', text: 'Change in velocity is 5.0 m/s in 2.5 s, giving a = 2.0 m/s².' },
    ],
  },
  {
    id: 'we-do',
    stepLabel: 'Example 2 (We Do)',
    title: 'Already moving (u = 1.0 m/s)',
    u: 1.0,
    v: 6.0,
    t: 2.5,
    a: 2.0,
    tMax: 2.5,
    vMax: 6,
    tTicks: [0, 0.5, 1.0, 1.5, 2.0, 2.5],
    vTicks: [0, 1, 2, 3, 4, 5, 6],
    formula: {
      lhs: 'a',
      num: '6.0 - 1.0',
      den: '2.5',
      result: '2.0 m/s²',
      ariaLabel: 'a equals 6.0 minus 1.0 divided by 2.5 equals 2.0 metres per second squared',
    },
    trapNote: {
      showTrap: true,
      title: 'Common v / t trap (wrong):',
      wrongNum: '6.0',
      wrongDen: '2.5',
      wrongResult: '2.4 m/s²',
      wrongAriaLabel: 'wrong calculation 6.0 divided by 2.5 equals 2.4 metres per second squared',
      body: 'Dividing final velocity v by time forgets to subtract u = 1.0 m/s. The velocity only gained 5.0 m/s, so the true acceleration is 2.0 m/s².',
    },
    bullets: [
      { anchor: 'Given:', text: 'u = 1.0 m/s, v = 6.0 m/s, t = 2.5 s.' },
      { anchor: 'Subtract u first:', text: 'v - u = 6.0 - 1.0 = 5.0 m/s.' },
      { anchor: 'Same gradient:', text: 'Line has the exact same steepness (2.0 m/s²) as Example 1.' },
    ],
  },
]);

export const DT_HYBRID_SEGMENTS = Object.freeze([
  {
    id: 'steady',
    pillLabel: '1. Steady speed',
    shortTitle: 'Steady speed',
    interval: '0 to 4 s',
    t1: 0,
    t2: 4,
    d1: 0,
    d2: 6,
    speed: 1.5,
    isSloped: true,
    formula: {
      lhs: 'v',
      num: '6.0 m',
      den: '4.0 s',
      result: '1.5 m/s',
      ariaLabel: 'v equals 6.0 metres divided by 4.0 seconds equals 1.5 metres per second',
    },
    riseLabel: 's = 6.0 m',
    runLabel: 't = 4.0 s',
    takeawayAnchor: 'Straight upward slope:',
    takeawayBody: 'Constant gradient gives a steady speed of 1.5 m/s from 0 to 4 s.',
  },
  {
    id: 'rest',
    pillLabel: '2. At rest',
    shortTitle: 'At rest',
    interval: '4 to 7 s',
    t1: 4,
    t2: 7,
    d1: 6,
    d2: 6,
    speed: 0,
    isSloped: false,
    formula: {
      lhs: 'v',
      num: '0.0 m',
      den: '3.0 s',
      result: '0.0 m/s',
      ariaLabel: 'v equals 0.0 metres divided by 3.0 seconds equals 0.0 metres per second',
    },
    riseLabel: null,
    runLabel: 't = 3.0 s',
    takeawayAnchor: 'Flat horizontal line:',
    takeawayBody: 'Distance stays fixed at 6.0 m for 3.0 s, so gradient and speed are 0.0 m/s.',
  },
  {
    id: 'faster',
    pillLabel: '3. Faster speed',
    shortTitle: 'Faster speed',
    interval: '7 to 10 s',
    t1: 7,
    t2: 10,
    d1: 6,
    d2: 12,
    speed: 2.0,
    isSloped: true,
    formula: {
      lhs: 'v',
      num: '6.0 m',
      den: '3.0 s',
      result: '2.0 m/s',
      ariaLabel: 'v equals 6.0 metres divided by 3.0 seconds equals 2.0 metres per second',
    },
    riseLabel: 's = 6.0 m',
    runLabel: 't = 3.0 s',
    takeawayAnchor: 'Steeper straight slope:',
    takeawayBody: 'Covering 6.0 m in 3.0 s gives a steeper gradient and a faster speed of 2.0 m/s.',
  },
]);

export const DT_HYBRID_PILLS = Object.freeze([
  { id: 'steady', label: '1. Steady speed' },
  { id: 'rest', label: '2. At rest' },
  { id: 'faster', label: '3. Faster speed' },
  { id: 'combined', label: '4. Combined journey' },
]);

export const VT_HYBRID_PILLS = Object.freeze([
  { id: 'constant', label: '1. Constant velocity' },
  { id: 'accel-zero', label: '2. Speeding up (u = 0)' },
  { id: 'accel-nonzero', label: '3. Speeding up (u > 0)' },
  { id: 'decel', label: '4. Deceleration' },
  { id: 'combined', label: '5. Combined journey' },
]);

export const VT_ISOLATED_CASES = Object.freeze({
  constant: {
    id: 'constant',
    title: 'Constant velocity (8.0 m/s)',
    tMax: 4,
    vMax: 10,
    tTicks: [0, 1, 2, 3, 4],
    vTicks: [0, 2, 4, 6, 8, 10],
    t1: 0,
    t2: 4,
    v1: 8,
    v2: 8,
    accel: 0,
    gradientFormula: {
      lhs: 'a',
      num: '8.0 - 8.0',
      den: '4.0',
      result: '0.0 m/s²',
      ariaLabel: 'a equals 8.0 minus 8.0 divided by 4.0 equals 0.0 metres per second squared',
    },
    areaNote: 'Rectangle down to v = 0: s = 4.0 x 8.0 = 32.0 m.',
    gradientNote: 'Horizontal line has zero gradient, so acceleration is 0.0 m/s².',
  },
  'accel-zero': {
    id: 'accel-zero',
    title: 'Speeding up from rest (u = 0 m/s)',
    tMax: 4,
    vMax: 10,
    tTicks: [0, 1, 2, 3, 4],
    vTicks: [0, 2, 4, 6, 8, 10],
    t1: 0,
    t2: 4,
    v1: 0,
    v2: 8,
    accel: 2.0,
    gradientFormula: {
      lhs: 'a',
      num: '8.0 - 0',
      den: '4.0',
      result: '2.0 m/s²',
      ariaLabel: 'a equals 8.0 minus 0 divided by 4.0 equals 2.0 metres per second squared',
    },
    areaNote: 'Triangle down to v = 0: s = 0.5 x 4.0 x 8.0 = 16.0 m.',
    gradientNote: 'Straight upward slope from 0 to 8.0 m/s gives uniform acceleration 2.0 m/s².',
  },
  'accel-nonzero': {
    id: 'accel-nonzero',
    title: 'Speeding up when already moving (u = 2.0 m/s)',
    tMax: 4,
    vMax: 10,
    tTicks: [0, 1, 2, 3, 4],
    vTicks: [0, 2, 4, 6, 8, 10],
    t1: 0,
    t2: 4,
    v1: 2,
    v2: 8,
    accel: 1.5,
    gradientFormula: {
      lhs: 'a',
      num: '8.0 - 2.0',
      den: '4.0',
      result: '1.5 m/s²',
      ariaLabel: 'a equals 8.0 minus 2.0 divided by 4.0 equals 1.5 metres per second squared',
    },
    areaNote:
      'Total distance reaches down to v = 0: bottom rectangle (4.0 x 2.0 = 8.0 m) + top triangle (0.5 x 4.0 x 6.0 = 12.0 m) = 20.0 m.',
    gradientNote: 'Subtract u = 2.0 m/s first: gradient = (8.0 - 2.0) / 4.0 = 1.5 m/s².',
  },
  decel: {
    id: 'decel',
    title: 'Uniform deceleration to rest (8.0 to 0 m/s)',
    tMax: 4,
    vMax: 10,
    tTicks: [0, 1, 2, 3, 4],
    vTicks: [0, 2, 4, 6, 8, 10],
    t1: 0,
    t2: 4,
    v1: 8,
    v2: 0,
    accel: -2.0,
    gradientFormula: {
      lhs: 'a',
      num: '0 - 8.0',
      den: '4.0',
      result: '-2.0 m/s²',
      ariaLabel: 'a equals 0 minus 8.0 divided by 4.0 equals minus 2.0 metres per second squared',
    },
    areaNote: 'Triangle down to v = 0: object still moves forward by s = 0.5 x 4.0 x 8.0 = 16.0 m.',
    gradientNote: 'Downward straight slope gives negative acceleration (deceleration) of -2.0 m/s².',
  },
});

export const VT_COMBINED_STAGES = Object.freeze([
  {
    id: 'vt-seg-1',
    label: '0 to 4 s',
    title: 'Speeding up (u = 0)',
    t1: 0,
    t2: 4,
    v1: 0,
    v2: 8,
    accel: 2.0,
    gradientFormula: {
      lhs: 'a',
      num: '8.0 - 0',
      den: '4.0',
      result: '2.0 m/s²',
      ariaLabel: 'a equals 8.0 minus 0 divided by 4.0 equals 2.0 metres per second squared',
    },
    areaSummary: 'Triangle = 0.5 x 4.0 x 8.0 = 16.0 m',
  },
  {
    id: 'vt-seg-2',
    label: '4 to 8 s',
    title: 'Constant velocity',
    t1: 4,
    t2: 8,
    v1: 8,
    v2: 8,
    accel: 0.0,
    gradientFormula: {
      lhs: 'a',
      num: '8.0 - 8.0',
      den: '4.0',
      result: '0.0 m/s²',
      ariaLabel: 'a equals 8.0 minus 8.0 divided by 4.0 equals 0.0 metres per second squared',
    },
    areaSummary: 'Rectangle = 4.0 x 8.0 = 32.0 m',
  },
  {
    id: 'vt-seg-3',
    label: '8 to 10 s',
    title: 'Deceleration',
    t1: 8,
    t2: 10,
    v1: 8,
    v2: 0,
    accel: -4.0,
    gradientFormula: {
      lhs: 'a',
      num: '0 - 8.0',
      den: '2.0',
      result: '-4.0 m/s²',
      ariaLabel: 'a equals 0 minus 8.0 divided by 2.0 equals minus 4.0 metres per second squared',
    },
    areaSummary: 'Triangle = 0.5 x 2.0 x 8.0 = 8.0 m',
  },
]);

/**
 * Compute exact bottom-rectangle + top-triangle area decomposition down to v = 0
 * for any linear v-t segment from (t1, v1) to (t2, v2).
 */
export function computeVtSegmentArea(t1, t2, v1, v2) {
  const dt = Math.max(0, t2 - t1);
  const vMin = Math.max(0, Math.min(v1, v2));
  const vMax = Math.max(0, Math.max(v1, v2));
  const rectArea = roundTo(dt * vMin, 2);
  const triArea = roundTo(0.5 * dt * (vMax - vMin), 2);
  return {
    dt: roundTo(dt, 2),
    vBase: roundTo(vMin, 2),
    vPeak: roundTo(vMax, 2),
    rectArea,
    triArea,
    totalArea: roundTo(rectArea + triArea, 2),
  };
}
