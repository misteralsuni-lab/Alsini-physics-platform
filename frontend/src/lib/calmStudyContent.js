/**
 * Calm-surface student copy & notation helpers for `/dev/dashboard-calm`.
 *
 * Enforces locked Pass 2 rules:
 * - Slide 1 concise 1-line definitions (~56 words, zero double colons)
 * - Regular sans-serif prose for simple value+unit pairs (24 m, 0 m, 5 m/s)
 *   so copy-paste never doubles ("24 m 24 m") while keeping equations in stacked KaTeX
 * - Zero Δt / Δd / Δs / Δv or teacher jargon ("WE DO", "STAGE 4") in Student Mode
 */

export const CALM_BLOCK1_FOUNDATION_MD = [
  '- **Time (t):** Measures how long a motion takes, in seconds (s).',
  '- **Distance vs. Displacement:** Distance is total path length (m); displacement is straight-line distance in a specified direction.',
  '- **Speed vs. Velocity:** Speed is how fast an object moves (5 m/s); velocity is speed in a specified direction (5 m/s East).',
  '- **Scalar vs. Vector:** A scalar has magnitude only; a vector has magnitude and direction.',
].join('\n');

const SIMPLE_UNIT_MATH_RE =
  /\$(-?\d+(?:\.\d+)?)\s*\\text\{\s*([^}]+?)\s*\}\$/g;
const SIMPLE_UNIT_ONLY_RE = /\$\\text\{\s*([a-zA-Z/]+)\s*\}\$/g;
const SIMPLE_NUM_ONLY_RE = /\$(-?\d+(?:\.\d+)?)\$/g;

/**
 * Convert simple inline KaTeX value+unit pairs like `$24\text{ m}$` or `$5\text{ m/s}$`
 * to regular sans-serif text (`24 m`, `5 m/s`) while preserving equations (`=`, `\dfrac`, `^`, `_`).
 */
export function normalizeCalmProseMath(text) {
  if (typeof text !== 'string' || !text) return '';
  return text
    .replace(SIMPLE_UNIT_MATH_RE, (_, num, unit) => `${num} ${unit.trim()}`)
    .replace(SIMPLE_UNIT_ONLY_RE, (_, unit) => unit.trim())
    .replace(SIMPLE_NUM_ONLY_RE, (_, num) => num)
    .replace(/\$(\d+(?:\.\d+)?)\s*\\text\{\s*m\/s\s*\}\^2\$/g, '$1 m/s²')
    .replace(/([0-9])\s*m\/s\^2\b/g, '$1 m/s²');
}

/**
 * Format worked-example stage labels cleanly for Student Mode (removing "I Do / We Do" jargon).
 */
export function formatWorkedExampleStage(stage, { calmVariant = false, isTeacherMode = false } = {}) {
  if (!calmVariant || isTeacherMode) return stage;
  const raw = String(stage || '');
  if (/we do/i.test(raw)) return 'Guided Practice';
  if (/i do/i.test(raw)) return 'Worked Example';
  return raw;
}
