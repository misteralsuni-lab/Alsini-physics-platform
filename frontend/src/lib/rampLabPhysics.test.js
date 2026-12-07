import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RAMP_LENGTH_M,
  START_MARK_M,
  BUMPER_STOP_MARGIN_M,
  RAMP_HEIGHT_PRESETS_M,
  TRACK_DISTANCE_PRESETS_M,
  DEFAULT_CARD_LENGTH_M,
  computeAcceleration,
  computeRampAngleDeg,
  computeIdealRun,
  computeCoastThroughRun,
  computeGateInterruptState,
  sampleRunTelemetry,
  sampleInstantMotion,
  sampleCoastThroughMotion,
  simulateTrialTiming,
  computeTrialRowStats,
  buildGraphPlotModel,
  buildVmrTutorContext,
  buildContextualTutorTriggers,
} from './rampLabPhysics.js';
import {
  resolvePerimeterCallouts,
  computeLeaderEndpoint,
  buildStageChromeObstacles,
} from './ramp3dCallouts.js';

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

  it('decouples timer lock at FINISH/GATE 2 from physical coast-through to end bumper (BUG-02)', () => {
    const a = computeAcceleration(0.2, RAMP_LENGTH_M); // 0.9 m/s^2
    const dist = 0.8;
    const run = computeCoastThroughRun(dist, a, RAMP_LENGTH_M, DEFAULT_CARD_LENGTH_M);

    assert.equal(run.maxPhysicalTravelM, 1.13);
    assert.ok(run.bumperTimeS > run.totalTimeS, 'Car must continue rolling after crossing FINISH / GATE 2');

    // Exactly at FINISH / GATE 2 crossing: timer locks, car nose is at 0.84 m (Gate 2 broken)
    const atFinish = sampleCoastThroughMotion(dist, a, run.totalTimeS, RAMP_LENGTH_M);
    assert.equal(atFinish.hasCrossedFinish, true);
    assert.equal(atFinish.hasHitBumper, false);
    assert.equal(atFinish.t, run.totalTimeS);
    assert.equal(atFinish.s, dist);
    assert.equal(atFinish.v, run.finalSpeedMs);
    assert.ok(Math.abs(atFinish.physicalTravelM - dist) < 1e-3);

    // Mid-coast past Gate 2: timer & timed s stay locked while car clears 0.10 m interrupt card past Gate 2
    const midCoastT = (run.totalTimeS + run.bumperTimeS) / 2;
    const midCoast = sampleCoastThroughMotion(dist, a, midCoastT, RAMP_LENGTH_M);
    assert.equal(midCoast.t, run.totalTimeS);
    assert.equal(midCoast.s, dist);
    assert.equal(midCoast.v, run.finalSpeedMs);
    assert.ok(midCoast.physicalTravelM > dist + DEFAULT_CARD_LENGTH_M, 'Interrupt card clears Gate 2 during coast');
    assert.ok(midCoast.benchSpeedMs > 0);

    // On end-stop bumper contact: physical travel reaches 1.13 m (carFront = 1.17 m), benchSpeedMs = 0
    const atBumper = sampleCoastThroughMotion(dist, a, run.bumperTimeS, RAMP_LENGTH_M);
    assert.equal(atBumper.hasHitBumper, true);
    assert.equal(atBumper.isFinished, true);
    assert.equal(atBumper.t, run.totalTimeS);
    assert.equal(atBumper.s, dist);
    assert.equal(atBumper.v, run.finalSpeedMs);
    assert.equal(atBumper.physicalTravelM, RAMP_LENGTH_M - START_MARK_M - BUMPER_STOP_MARGIN_M);
    assert.equal(atBumper.benchSpeedMs, 0);

    // Edge case: trackDistanceM = 1.20 m still reaches totalTimeS without NaN or clipping past bumper
    const fullTrack = sampleCoastThroughMotion(1.2, a, 5.0, RAMP_LENGTH_M);
    assert.equal(fullTrack.hasHitBumper, true);
    assert.equal(fullTrack.s, 1.2);
    assert.equal(fullTrack.physicalTravelM, 1.13);
    assert.equal(run.totalVisualTimeS, run.bumperTimeS);

    // Gate 2 optical beam transitions cleanly clear -> interrupted -> clear as 0.10 m card passes completely through
    const finishMarkM = START_MARK_M + dist; // 0.84 m
    const beforeGate2 = computeGateInterruptState({
      carFrontM: finishMarkM - 0.02,
      startMarkM: START_MARK_M,
      finishMarkM,
      cardLengthM: DEFAULT_CARD_LENGTH_M,
    });
    const insideGate2 = computeGateInterruptState({
      carFrontM: finishMarkM + 0.04,
      startMarkM: START_MARK_M,
      finishMarkM,
      cardLengthM: DEFAULT_CARD_LENGTH_M,
    });
    const clearedGate2 = computeGateInterruptState({
      carFrontM: finishMarkM + DEFAULT_CARD_LENGTH_M + 0.02,
      startMarkM: START_MARK_M,
      finishMarkM,
      cardLengthM: DEFAULT_CARD_LENGTH_M,
    });
    assert.equal(beforeGate2.gate2State, 'clear');
    assert.equal(insideGate2.gate2State, 'interrupted');
    assert.equal(clearedGate2.gate2State, 'clear');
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

  it('builds 3 grouped, ZPD-calibrated contextual Ask AI Tutor categories with strict ADR-0005 & ADR-0006 fidelity', () => {
    const allowedFormulaRefs = new Set([
      'ch1.average_speed',
      'ch1.acceleration',
      'ch1.uniform_acceleration',
      'ch1.dt_gradient',
      'ch1.vt_gradient',
      'ch1.vt_area',
    ]);
    const forbiddenTerms = [
      '50 hz',
      'hertz',
      'frequency',
      'ticker',
      'forces',
      'resultant force',
      'friction',
      'f = ma',
      'drag',
      'air resistance',
      'terminal velocity',
      'momentum',
      'kinetic energy',
      'human error',
      '\u2014', // zero em dashes in student-facing copy
    ];

    // 1. Setup stage (0 trials)
    const setupState = buildContextualTutorTriggers({
      ivMode: 'height',
      timingMode: 'stopwatch',
      activeGraph: 'd-t',
      rampHeightM: 0.2,
      trackDistanceM: 0.8,
      rows: [],
    });
    assert.equal(setupState.zpdStage, 'setup');
    assert.equal(setupState.groups.length, 3);
    assert.equal(setupState.topicChips.length, 3);
    assert.equal(setupState.groups.reduce((sum, g) => sum + g.triggers.length, 0), 6);
    assert.equal(setupState.primaryByArea.graph.formulaRef, 'ch1.dt_gradient');

    // 2. Spot-anomaly stage (uncircled outlier)
    const anomalyRow = {
      ivValue: 0.2,
      trials: [
        { timeS: 1.32 },
        { timeS: 1.35 },
        { timeS: 1.91, isInjectedAnomaly: true, causeTag: 'Stopped stopwatch late' },
      ],
      excludedIndices: [],
    };
    const spotState = buildContextualTutorTriggers({
      ivMode: 'height',
      timingMode: 'stopwatch',
      activeGraph: 'v-t',
      rampHeightM: 0.2,
      trackDistanceM: 0.8,
      rows: [anomalyRow],
    });
    assert.equal(spotState.zpdStage, 'spot_anomaly');
    assert.equal(spotState.primaryByArea.table.badge, 'Off-Line x');
    assert.ok(spotState.primaryByArea.table.prompt.includes('t3 = 1.91 s'));
    assert.equal(spotState.primaryByArea.graph.badge, 'Off-Line x');

    // 3. Explain-anomaly stage (outlier circled & omitted)
    const explainState = buildContextualTutorTriggers({
      ivMode: 'height',
      timingMode: 'stopwatch',
      activeGraph: 'v-t',
      rampHeightM: 0.2,
      trackDistanceM: 0.8,
      rows: [{ ...anomalyRow, excludedIndices: [2] }],
    });
    assert.equal(explainState.zpdStage, 'explain_anomaly');
    assert.equal(explainState.primaryByArea.table.badge, 'Circled');
    assert.equal(explainState.primaryByArea.graph.formulaRef, 'ch1.vt_area');

    // 4. Analyse-trend stage (2+ clean rows with light gates)
    const trendState = buildContextualTutorTriggers({
      ivMode: 'distance',
      timingMode: 'light_gates',
      activeGraph: 'v-t',
      rampHeightM: 0.2,
      trackDistanceM: 0.8,
      rows: [
        { ivValue: 0.6, trials: [{ timeS: 1.155 }, { timeS: 1.154 }, { timeS: 1.156 }], excludedIndices: [] },
        { ivValue: 0.8, trials: [{ timeS: 1.333 }, { timeS: 1.332 }, { timeS: 1.334 }], excludedIndices: [] },
      ],
    });
    assert.equal(trendState.zpdStage, 'analyse_trend');
    assert.equal(trendState.primaryByArea.table.formulaRef, 'ch1.uniform_acceleration');

    // Verify allow-listed formulaRef, concise Grade 9 ZPD framing, and zero forbidden terms
    for (const bundle of [setupState, spotState, explainState, trendState]) {
      for (const group of bundle.groups) {
        for (const tr of group.triggers) {
          assert.ok(
            allowedFormulaRefs.has(tr.formulaRef),
            `Unexpected formulaRef "${tr.formulaRef}" on trigger "${tr.id}"`
          );
          assert.ok(
            tr.prompt.includes('Grade 9'),
            `Trigger "${tr.id}" should include Grade 9 ZPD calibration`
          );
        }
      }
      const serialized = JSON.stringify(bundle).toLowerCase();
      for (const word of forbiddenTerms) {
        assert.equal(
          serialized.includes(word),
          false,
          `Contextual tutor triggers must never contain "${word}"`
        );
      }
    }

    // Verify buildVmrTutorContext respects allow-listed formulaRef and rejects spoofed ones
    const customCtx = buildVmrTutorContext({
      activeGraph: 'd-t',
      formulaRef: 'ch1.uniform_acceleration',
    });
    assert.equal(customCtx.interactiveState.formula_ref, 'ch1.uniform_acceleration');

    const spoofedCtx = buildVmrTutorContext({
      activeGraph: 'd-t',
      formulaRef: 'malicious.injection',
    });
    assert.equal(spoofedCtx.interactiveState.formula_ref, 'ch1.average_speed');

    // Verify Spot the Error auditState is threaded into buildVmrTutorContext() within ADR-0005 bounds
    const auditStage1Ctx = buildVmrTutorContext({
      activeGraph: 'd-t',
      timingMode: 'stopwatch',
      auditState: {
        enabled: true,
        rulerFixed: false,
        eyeFixed: true,
        stage2RunCompleted: false,
        anomalyCircled: false,
      },
    });
    assert.equal(auditStage1Ctx.auditState.stage, 'stage1_apparatus');
    assert.ok(auditStage1Ctx.interactiveState.practical_sim.vmr.measure.includes('tilted vertical ruler'));
    assert.ok(auditStage1Ctx.interactiveState.practical_sim.vmr.measure.length <= 160);

    const auditStage2Ctx = buildVmrTutorContext({
      activeGraph: 'd-t',
      timingMode: 'stopwatch',
      auditState: {
        enabled: true,
        rulerFixed: true,
        eyeFixed: true,
        stage2RunCompleted: true,
        anomalyCircled: false,
      },
    });
    assert.equal(auditStage2Ctx.auditState.stage, 'stage2_anomaly');
    assert.ok(auditStage2Ctx.interactiveState.practical_sim.vmr.repeat.includes('Stage 2'));

    const auditSerialized = JSON.stringify([auditStage1Ctx, auditStage2Ctx]).toLowerCase();
    for (const word of forbiddenTerms) {
      assert.equal(
        auditSerialized.includes(word),
        false,
        `Audit VMR context must never contain "${word}"`
      );
    }
  });

  it('displaces 3D projected labels cleanly off the toy car into perimeter slots with non-overlapping rects and border leader lines', () => {
    const scenarios = [
      { width: 720, height: 340, carX: 250, carY: 190 },
      { width: 540, height: 300, carX: 260, carY: 175 },
      { width: 960, height: 560, carX: 460, carY: 310 },
    ];

    for (const sc of scenarios) {
      const carBox = {
        left: sc.carX - 42,
        right: sc.carX + 42,
        top: sc.carY - 26,
        bottom: sc.carY + 18,
      };
      const chrome = buildStageChromeObstacles(sc.width, sc.height);

      const resolved = resolvePerimeterCallouts({
        viewport: { width: sc.width, height: sc.height },
        carBox,
        items: [
          { id: 'h', zone: 'left', anchorX: sc.width * 0.19, anchorY: sc.height * 0.42, width: 108, height: 20, visible: true },
          { id: 'setSquare', zone: 'left', anchorX: sc.width * 0.21, anchorY: sc.height * 0.68, width: 92, height: 20, visible: true },
          { id: 'start', zone: 'top', priority: 1, anchorX: sc.carX - 24, anchorY: sc.carY - 12, preferredOffsetX: -24, width: 100, height: 20, visible: true },
          { id: 'eye', zone: 'top', priority: 2, anchorX: sc.width * 0.62, anchorY: sc.height * 0.46, preferredOffsetX: -54, preferredOffsetY: -22, width: 132, height: 20, visible: true },
          { id: 'card', zone: 'top', priority: 3, anchorX: sc.carX, anchorY: sc.carY - 22, preferredOffsetY: -20, width: 72, height: 20, visible: false },
          { id: 'finish', zone: 'top', priority: 4, anchorX: sc.width * 0.68, anchorY: sc.height * 0.56, preferredOffsetX: 28, width: 92, height: 20, visible: true },
          { id: 's', zone: 'bottom', anchorX: sc.width * 0.48, anchorY: sc.height * 0.64, width: 118, height: 20, visible: true },
        ],
      });

      assert.equal(resolved.card.visible, false);

      const visibleSlots = Object.values(resolved).filter((slot) => slot.visible);
      assert.equal(visibleSlots.length, 6);

      // Zero visible label may intersect the toy car box, bottom legend, or any sibling label
      for (let i = 0; i < visibleSlots.length; i += 1) {
        const slot = visibleSlots[i];
        const overlapsCar = !(
          slot.rect.right <= carBox.left ||
          slot.rect.left >= carBox.right ||
          slot.rect.bottom <= carBox.top ||
          slot.rect.top >= carBox.bottom
        );
        assert.equal(
          overlapsCar,
          false,
          `Label "${slot.id}" must not overlap toy car in ${sc.width}x${sc.height}`
        );
        assert.ok(
          slot.rect.bottom <= chrome.bottomLegend.top,
          `Label "${slot.id}" must stay above bottom legend in ${sc.width}x${sc.height}`
        );
        for (let j = i + 1; j < visibleSlots.length; j += 1) {
          const other = visibleSlots[j];
          const overlapsSibling = !(
            slot.rect.right <= other.rect.left ||
            slot.rect.left >= other.rect.right ||
            slot.rect.bottom <= other.rect.top ||
            slot.rect.top >= other.rect.bottom
          );
          assert.equal(
            overlapsSibling,
            false,
            `Labels "${slot.id}" and "${other.id}" must not overlap in ${sc.width}x${sc.height}`
          );
        }
      }

      // Leader line endpoint must sit on the pill border
      const end = computeLeaderEndpoint(200, 100, 100, 20, 200, 220);
      assert.equal(end.x, 200);
      assert.equal(end.y, 110);
    }
  });
});
