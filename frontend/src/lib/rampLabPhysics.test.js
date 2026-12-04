import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RAMP_LENGTH_M,
  RAMP_HEIGHT_PRESETS_M,
  TRACK_DISTANCE_PRESETS_M,
  DEFAULT_CARD_LENGTH_M,
  computeAcceleration,
  computeRampAngleDeg,
  computeIdealRun,
  sampleRunTelemetry,
  sampleInstantMotion,
  simulateTrialTiming,
  computeTrialRowStats,
  buildGraphPlotModel,
  buildVmrTutorContext,
} from './rampLabPhysics.js';

describe('rampLabPhysics', () => {
  it('computes smooth-runway acceleration scaling linearly with h / L and realistic classroom timings', () => {
    const aLow = computeAcceleration(0.1, RAMP_LENGTH_M);
    const aMid = computeAcceleration(0.2, RAMP_LENGTH_M);
    const aHigh = computeAcceleration(0.3, RAMP_LENGTH_M);

    assert.ok(aLow > 0);
    assert.equal(Math.round((aMid / aLow) * 100) / 100, 2);
    assert.equal(Math.round((aHigh / aLow) * 100) / 100, 3);

    // Every preset pair must produce classroom-realistic timings in [0.5 s, 2.8 s]
    for (const h of RAMP_HEIGHT_PRESETS_M) {
      const a = computeAcceleration(h, RAMP_LENGTH_M);
      for (const s of TRACK_DISTANCE_PRESETS_M) {
        const run = computeIdealRun(s, a, DEFAULT_CARD_LENGTH_M);
        assert.ok(
          run.totalTimeS >= 0.5 && run.totalTimeS <= 2.8,
          `Expected timing in [0.5, 2.8] s for h=${h}, s=${s}, got ${run.totalTimeS}`
        );
      }
    }
  });

  it('maintains exact uniform-acceleration identities across ideal run and sampled telemetry', () => {
    const a = computeAcceleration(0.2, RAMP_LENGTH_M);
    const dist = 0.8;
    const ideal = computeIdealRun(dist, a, 0.1);

    // averageSpeed = s / t
    assert.ok(Math.abs(ideal.averageSpeedMs - dist / ideal.totalTimeS) < 1e-3);
    // finalSpeed = a * t = 2 * averageSpeed
    assert.ok(Math.abs(ideal.finalSpeedMs - a * ideal.totalTimeS) < 1e-3);
    assert.ok(Math.abs(ideal.finalSpeedMs - 2 * ideal.averageSpeedMs) < 1e-3);
    // v^2 = u^2 + 2as (with u = 0)
    assert.ok(Math.abs(ideal.finalSpeedMs ** 2 - 2 * a * dist) < 1e-2);
    // gatePassageTime = cardLengthM / finalSpeed
    assert.ok(Math.abs(ideal.gatePassageTimeS - 0.1 / ideal.finalSpeedMs) < 1e-3);

    const series = sampleRunTelemetry(dist, a, 40);
    assert.equal(series.length, 41);
    assert.deepEqual(series[0], { t: 0, s: 0, v: 0 });
    assert.ok(Math.abs(series[40].s - dist) < 1e-3);
    assert.ok(Math.abs(series[40].v - ideal.finalSpeedMs) < 1e-3);

    const mid = sampleInstantMotion(dist, a, ideal.totalTimeS / 2);
    assert.ok(Math.abs(mid.s - dist / 4) < 1e-3);
    assert.ok(Math.abs(mid.progress - 0.5) < 1e-3);
    assert.equal(mid.isFinished, false);
  });

  it('simulates deterministic seeded timings for stopwatch, injected anomaly, and light gates', () => {
    const sw1 = simulateTrialTiming({ idealTimeS: 1.33, timingMode: 'stopwatch', seed: 11 });
    const sw2 = simulateTrialTiming({ idealTimeS: 1.33, timingMode: 'stopwatch', seed: 11 });
    assert.deepEqual(sw1, sw2);
    assert.equal(sw1.decimals, 2);
    assert.ok(Math.abs(sw1.timeS - 1.33) <= 0.15);

    const anomaly = simulateTrialTiming({
      idealTimeS: 1.33,
      timingMode: 'stopwatch',
      seed: 12,
      injectAnomaly: true,
    });
    assert.equal(anomaly.isInjectedAnomaly, true);
    assert.ok(
      anomaly.causeTag === 'Stopped stopwatch late' ||
        anomaly.causeTag === 'Stopped stopwatch early'
    );
    assert.ok(Math.abs(anomaly.timeS - 1.33) >= 0.35);

    const lg = simulateTrialTiming({ idealTimeS: 1.33, timingMode: 'light_gates', seed: 11 });
    assert.equal(lg.decimals, 3);
    assert.ok(Math.abs(lg.timeS - 1.33) <= 0.005);
  });

  it('computes Edexcel row stats, flags anomalies, omits excluded readings, and verifies constant s / t^2', () => {
    const trials = [
      { timeS: 1.32 },
      { timeS: 1.35 },
      { timeS: 1.91, causeTag: 'Stopped stopwatch late' },
    ];

    const rawStats = computeTrialRowStats(trials, [], 0.8, 'stopwatch', 0.1);
    assert.deepEqual(rawStats.suggestedAnomalyIndices, [2]);
    assert.equal(rawStats.validCount, 3);

    const cleanStats = computeTrialRowStats(trials, [2], 0.8, 'stopwatch', 0.1);
    assert.equal(cleanStats.validCount, 2);
    assert.equal(cleanStats.excludedCount, 1);
    assert.equal(cleanStats.meanTimeS, 1.34);
    assert.equal(cleanStats.averageSpeedMs, 0.6);
    assert.equal(cleanStats.finalSpeedMs, 1.2);
    assert.equal(cleanStats.accelerationMs2, 0.9);
    assert.equal(cleanStats.sOverT2, 0.45);
  });

  it('builds ADR-0005-compliant VMR tutor context matching backend InteractiveState contract', () => {
    const ctx = buildVmrTutorContext({
      ivMode: 'height',
      timingMode: 'light_gates',
      activeGraph: 'v-t',
      rampHeightM: 0.2,
      trackDistanceM: 0.8,
      rampLengthM: RAMP_LENGTH_M,
      cardLengthM: 0.1,
      rows: [
        {
          ivValue: 0.2,
          trials: [{ timeS: 1.332 }, { timeS: 1.334 }, { timeS: 1.333 }],
          excludedIndices: [],
        },
      ],
    });

    assert.equal(ctx.timingMode, 'light_gates');
    assert.equal(ctx.activeGraph, 'v-t');
    assert.equal(ctx.recordedRows.length, 1);
    assert.equal(ctx.interactiveState.mode, 'practical_sim');
    assert.equal(ctx.interactiveState.practical_sim.mode, 'ramp');
    assert.equal(ctx.interactiveState.practical_sim.timing_method, 'light_gates');
    assert.equal(ctx.interactiveState.practical_sim.trials.length, 3);
    assert.ok(computeRampAngleDeg(0.2, RAMP_LENGTH_M) > 9);

    const serialized = JSON.stringify(ctx).toLowerCase();
    for (const forbidden of [
      '50 hz',
      'hertz',
      'frequency',
      'ticker',
      'friction',
      'f = ma',
      'drag',
      'terminal velocity',
      'momentum',
      'kinetic energy',
    ]) {
      assert.equal(
        serialized.includes(forbidden),
        false,
        `VMR tutor context must never contain "${forbidden}"`
      );
    }
  });

  it('builds graph plot model with row mean x markers, off-curve anomalies, consistent best-fit trend, and circling sync', () => {
    const a = computeAcceleration(0.2, RAMP_LENGTH_M);
    const ideal = computeIdealRun(0.8, a);
    const rowWithAnomaly = {
      ivValue: 0.2,
      trials: [
        { timeS: 1.32 },
        { timeS: 1.35 },
        { timeS: 1.91, isInjectedAnomaly: true, causeTag: 'Stopped stopwatch late' },
      ],
      excludedIndices: [],
    };

    const uncircled = buildGraphPlotModel({
      rows: [rowWithAnomaly],
      ivMode: 'height',
      activeIvValue: 0.2,
      trackDistanceM: 0.8,
      timingMode: 'stopwatch',
      idealRun: ideal,
      acceleration: a,
    });

    assert.equal(uncircled.rowMeanMarkers.length, 1);
    assert.equal(uncircled.anomalyMarkers.length, 1);
    assert.equal(uncircled.anomalyMarkers[0].isExcluded, false);
    assert.equal(uncircled.anomalyMarkers[0].trialLabel, 't3');
    assert.equal(uncircled.rowMeanMarkers[0].hasUncircledAnomaly, true);
    assert.ok(uncircled.axisBounds.tMax >= 1.91, 'Axis tMax must enclose late-stop outlier');
    // Best-fit trend ignores the clear outlier so the outlier sits visibly off-curve
    assert.ok(Math.abs(uncircled.trendAcceleration - a) < 0.08);

    const circled = buildGraphPlotModel({
      rows: [{ ...rowWithAnomaly, excludedIndices: [2] }],
      ivMode: 'height',
      activeIvValue: 0.2,
      trackDistanceM: 0.8,
      timingMode: 'stopwatch',
      idealRun: ideal,
      acceleration: a,
    });

    assert.equal(circled.anomalyMarkers.length, 1);
    assert.equal(circled.anomalyMarkers[0].isExcluded, true);
    assert.equal(circled.rowMeanMarkers[0].hasUncircledAnomaly, false);
    assert.equal(circled.rowMeanMarkers[0].meanTimeS, 1.34);
    assert.ok(circled.bestFitCurve.length > 0);
  });
});
