/**
 * Single-URL media configuration for EDUVLE Spec 1.5 Practical (4-Step PGCEi + EXP-01 Sculta CAD).
 * Lightweight runtime assets (.glb, .svg, .vtt) are bundled under /practical-media.
 * Set VITE_PRACTICAL_VIDEO_BASE_URL to a Supabase Storage / R2 bucket URL to stream MP4 briefings.
 */
const BASE_MEDIA_URL = '/practical-media';
const VIDEO_BASE_URL = (
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_PRACTICAL_MEDIA_URL) ||
  '/practical-media'
)
  .trim()
  .replace(/\/+$/, '');

export const MEDIA_CONFIG = Object.freeze({
  glbSculta: `${BASE_MEDIA_URL}/eduvle_spec15_ramp_sculta.glb`,
  blueprintSvg: `${BASE_MEDIA_URL}/eduvle_spec15_ramp_sculta_blueprint.svg`,
  step1Mp4: `${VIDEO_BASE_URL}/eduvle_spec15_step1_briefing_16x9.mp4`,
  step1Vtt: `${BASE_MEDIA_URL}/eduvle_spec15_step1_briefing.vtt`,
  step1YoutubeId: '',
  step3Mp4: `${VIDEO_BASE_URL}/eduvle_spec15_step3_plotting_16x9.mp4`,
  step3Vtt: `${BASE_MEDIA_URL}/eduvle_spec15_step3_plotting.vtt`,
  step3YoutubeId: '',
});

/**
 * Parse a WebVTT caption track into clean `{ start, end, text }` cues for accessible transcripts
 * and offline/no-MP4 walkthrough fallbacks (WCAG 1.2.1).
 */
export function parseVttCues(vttText) {
  if (typeof vttText !== 'string' || !vttText.trim()) return [];
  const blocks = vttText.replace(/\r\n/g, '\n').split(/\n\n+/);
  const cues = [];
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0 || lines[0].startsWith('WEBVTT')) continue;
    const tsIdx = lines.findIndex((l) => l.includes('-->'));
    if (tsIdx === -1) continue;
    const [rawStart, rawEnd] = lines[tsIdx].split('-->').map((s) => s.trim());
    const text = lines
      .slice(tsIdx + 1)
      .join(' ')
      .trim();
    if (!text) continue;
    const shortTs = (ts) => {
      const m = ts.match(/(?:(\d{2}):)?(\d{2}):(\d{2})/);
      if (!m) return ts;
      const mins = Number(m[2]);
      return `${mins}:${m[3]}`;
    };
    cues.push({
      start: shortTs(rawStart),
      end: shortTs(rawEnd),
      text,
    });
  }
  return cues;
}

export const STEP1_BRIEFING_MANIFEST = Object.freeze({
  badge: 'Video Walkthrough · 1 min 13 s · Captions ON',
  title: 'Investigating Motion on a Ramp: Apparatus & Timing Setup',
  pauseAtSeconds: 12.0,
  introText:
    'In this practical, you investigate how the steepness of a ramp or the distance travelled changes the time taken by a toy car rolling from rest. Before collecting measurements, watch how the apparatus is aligned: a vertical metre ruler checked with a 90 degree set square measures height h, while two optical light gates time the 0.10 m interrupt card cleanly to three decimal places. Pay close attention as the car passes Gate 2 and continues down the runway so you can predict what happens at the finish line before running your own trials.',
  watchFor: [
    'How the 90 degree set square sits flat on the bench to keep the vertical metre ruler upright.',
    'Why the 0.10 m card strip triggers Gate 1 at s = 0.00 m and Gate 2 at s = 0.80 m without stopping the car.',
    'Where the toy car actually comes to rest after the timer locks at Gate 2.',
  ],
  question: 'As the toy car clears Gate 2 at s = 0.80 m, what happens next on the runway?',
  options: [
    {
      id: 'a',
      label: 'The car stops instantly at Gate 2 as soon as the optical beam breaks.',
      correct: false,
      feedback:
        'Not quite. Gate 2 is an open optical arch with no physical barrier, so breaking the beam locks the timer without halting the car.',
    },
    {
      id: 'b',
      label:
        'Gate 2 locks the timer to 3 decimal places while the car coasts smoothly into the end-stop bumper at 1.17 m.',
      correct: true,
      feedback:
        'Exact! The 0.10 m card interrupts the optical beam to record t cleanly, and the car continues safely to the rubber end-stop bumper.',
    },
    {
      id: 'c',
      label: 'The timer keeps counting until the car hits the end-stop bumper at 1.17 m.',
      correct: false,
      feedback:
        'Close, but Gate 2 stops the timer the moment the leading edge of the card interrupts the beam at s = 0.80 m, not at the bumper.',
    },
  ],
});
