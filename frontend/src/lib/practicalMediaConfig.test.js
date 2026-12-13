import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  MEDIA_CONFIG,
  STEP1_BRIEFING_MANIFEST,
  parseVttCues,
} from './practicalMediaConfig.js';

describe('practicalMediaConfig', () => {
  it('points to bundled lightweight assets (.glb, .svg, .vtt) and env-swappable MP4 URLs', () => {
    assert.equal(MEDIA_CONFIG.glbSculta, '/practical-media/eduvle_spec15_ramp_sculta.glb');
    assert.equal(
      MEDIA_CONFIG.blueprintSvg,
      '/practical-media/eduvle_spec15_ramp_sculta_blueprint.svg'
    );
    assert.equal(MEDIA_CONFIG.step1Vtt, '/practical-media/eduvle_spec15_step1_briefing.vtt');
    assert.equal(MEDIA_CONFIG.step3Vtt, '/practical-media/eduvle_spec15_step3_plotting.vtt');
    assert.equal(
      MEDIA_CONFIG.step1Mp4,
      '/practical-media/eduvle_spec15_step1_briefing_16x9.mp4'
    );
    assert.equal(
      MEDIA_CONFIG.step3Mp4,
      '/practical-media/eduvle_spec15_step3_plotting_16x9.mp4'
    );
  });

  it('parses both bundled WebVTT subtitle files cleanly into timed cues', () => {
    const step1Path = fileURLToPath(
      new URL('../../public/practical-media/eduvle_spec15_step1_briefing.vtt', import.meta.url)
    );
    const step3Path = fileURLToPath(
      new URL('../../public/practical-media/eduvle_spec15_step3_plotting.vtt', import.meta.url)
    );
    const cues1 = parseVttCues(readFileSync(step1Path, 'utf8'));
    const cues3 = parseVttCues(readFileSync(step3Path, 'utf8'));
    assert.ok(cues1.length >= 8, 'Step 1 VTT should have at least 8 cues');
    assert.ok(cues3.length >= 5, 'Step 3 VTT should have at least 5 cues');
    assert.equal(cues1[0].start, '0:00');
    assert.ok(cues1.some((c) => c.text.includes('Prediction Pause')));
    assert.ok(cues3.some((c) => c.text.includes('Master Plotting Equation')));
  });

  it('keeps Step 1 briefing manifest strictly ADR-0005 compliant with zero em dashes', () => {
    const corpus = [
      STEP1_BRIEFING_MANIFEST.badge,
      STEP1_BRIEFING_MANIFEST.title,
      STEP1_BRIEFING_MANIFEST.introText,
      ...STEP1_BRIEFING_MANIFEST.watchFor,
      STEP1_BRIEFING_MANIFEST.question,
      ...STEP1_BRIEFING_MANIFEST.options.flatMap((o) => [o.label, o.feedback]),
    ].join(' ');
    const forbidden = /\b(50\s*hz|hertz|frequency|ticker-timer|friction|drag|momentum|kinetic energy|f\s*=\s*ma|human error)\b/i;
    assert.equal(forbidden.test(corpus), false, 'Manifest must not contain forbidden ADR-0005 terms');
    assert.equal(corpus.includes('\u2014'), false, 'Manifest must not contain em dashes');
    assert.equal(
      STEP1_BRIEFING_MANIFEST.options.filter((o) => o.correct).length,
      1,
      'Exactly one prediction option should be marked correct'
    );
  });
});
