/**
 * Pure text formatting helpers for Student Mode vs. Teacher/Dev Mode.
 *
 * Student Mode hides internal RAG/curriculum citation codes such as
 * `[EQ-CH1-01]`, `[BLK-01]`, `[EXM-1.6]`, `[WE-01]`, `[PRC-1.5]`,
 * `[SRC-A01]`, `[FIG-04]`, `[TAB-01]`, `[QN-01]`, `[SPEC-1.3]`, and
 * parenthetical Edexcel spec numbers like `(1.3, 1.4)`.
 *
 * Teacher/Dev Mode preserves the raw text verbatim for provenance auditing.
 */

const INTERNAL_CODE_CORE =
  '(?:EQ|BLK|EXM|WE|PRC|SRC|FIG|TAB|QN|SPEC)-(?:[A-Z0-9]{1,8}-)?[A-Z]?\\d+(?:\\.\\d+)?';

// Matches bracketed single or comma/semicolon-separated internal code lists,
// optionally wrapped in parentheses, e.g. `[EQ-CH1-01]`, `[BLK-01, EXM-1.6]`, `([WE-01])`.
const BRACKETED_INTERNAL_CODES_RE = new RegExp(
  `(?:\\(\\s*)?\\[\\s*${INTERNAL_CODE_CORE}(?:\\s*[,;·/]\\s*${INTERNAL_CODE_CORE})*\\s*\\](?:\\s*\\))?`,
  'gi'
);

// Matches parenthesized bare internal codes like `(EQ-CH1-01)` or `(PRC-1.5)`.
const PAREN_INTERNAL_CODES_RE = new RegExp(
  `\\(\\s*${INTERNAL_CODE_CORE}(?:\\s*[,;·/]\\s*${INTERNAL_CODE_CORE})*\\s*\\)`,
  'gi'
);

// Matches standalone bare internal code tokens (with optional surrounding middle-dot separator).
const BARE_INTERNAL_CODE_RE = new RegExp(
  `(?:\\s*·\\s*)?\\b${INTERNAL_CODE_CORE}\\b(?:\\s*·\\s*)?`,
  'gi'
);

// Matches parenthetical Edexcel specification lists in headings, e.g. `(1.3, 1.4)` or `(Spec 1.3–1.4)`.
const SPEC_PARENS_RE = /\s*\(\s*(?:Spec\s*)?\d+\.\d+(?:[\s,–—-]+\d+\.\d+)*\s*\)/gi;

function tidyLineSpacing(text) {
  return text
    .split('\n')
    .map((line) => {
      // Preserve leading indentation (e.g. markdown lists) while collapsing inner duplicate spaces.
      const match = line.match(/^([ \t]*)(.*)$/);
      const indent = match ? match[1] : '';
      const rest = (match ? match[2] : line)
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/[ \t]+([.,;:!?])/g, '$1')
        .replace(/\(\s*\)/g, '')
        .replace(/[ \t]+$/g, '');
      return `${indent}${rest}`;
    })
    .join('\n')
    .trim();
}

/**
 * Remove internal citation codes (`[EQ-CH1-01]`, `[BLK-...]`, `[EXM-...]`,
 * `[WE-...]`, `[PRC-...]`, etc.) from markdown or prose for Student Mode.
 */
export function stripInternalCodesForStudent(text) {
  if (typeof text !== 'string' || !text) return '';

  const cleaned = text
    .replace(BRACKETED_INTERNAL_CODES_RE, ' ')
    .replace(PAREN_INTERNAL_CODES_RE, ' ')
    .replace(BARE_INTERNAL_CODE_RE, (match) => (match.includes('·') ? ' ' : ''));

  return tidyLineSpacing(cleaned);
}

/**
 * Strip both internal citation codes and parenthetical spec numbers like `(1.3, 1.4)`
 * from student-facing headings and titles.
 */
export function cleanStudentHeading(text) {
  if (typeof text !== 'string' || !text) return '';
  return stripInternalCodesForStudent(text.replace(SPEC_PARENS_RE, ''));
}

/**
 * Return raw text in Teacher/Dev Mode, or Student-safe sanitized text in Student Mode.
 */
export function formatStudentOrTeacherText(text, isTeacherMode = false) {
  if (typeof text !== 'string' || !text) return '';
  return isTeacherMode ? text : stripInternalCodesForStudent(text);
}

/**
 * Grade 9 Edexcel Spec 1.5 student-safe accuracy tips (zero Hz/frequency concepts,
 * which are not introduced until Unit 3 Waves).
 */
export const STUDENT_SPEC_1_5_ACCURACY_TIPS = [
  'Release the toy car or trolley from rest at the exact same marked line (no push), and start/stop the stopwatch consistently as the front of the car crosses each mark.',
  'Measure the distance between the two marks with a metre ruler read at eye level to avoid parallax error.',
  'Repeat the timing at least 3 times, discard any anomalies, and calculate the mean time (or use light gates to remove human reaction-time error).',
];

const OUT_OF_SPEC_CH1_PRACTICAL_RE =
  /\b50\s*hz\b|\bhz\b|\bfrequency\b|ticker[- ]?timer|overlapping start dots|10-space|dot[- ]space/i;

const STUDENT_DEFAULT_PRACTICAL_METHOD = {
  name: 'Ramp, Toy Car & Motion Timer Investigation',
  summary:
    'Investigate the motion of everyday objects such as toy cars, trolleys, or tennis balls using repeatable distance and time measurements.',
  procedure_steps: [
    'Set up a gentle ramp on the bench and mark clear start and finish lines a known distance apart.',
    'Measure the distance $s$ between the two marks using a metre ruler read at eye level.',
    'Release the toy car or trolley from rest at the start line and measure the time $t$ taken to travel between the marks using a stopwatch or light gates.',
    'Repeat at least three times, discard any anomalies, find the mean time, and calculate average speed using $v = \\dfrac{s}{t}$.',
  ],
  accuracy_notes: STUDENT_SPEC_1_5_ACCURACY_TIPS,
};

/**
 * Filter and sanitize practical methods for Student Mode so out-of-spec Unit 3
 * concepts (such as 50 Hz / frequency / ticker-timer dot intervals) stay strictly
 * inside Teacher / Dev Mode while Student Mode displays Spec 1.5 ramp, metre ruler,
 * and stopwatch / light gates guidance.
 */
export function buildPracticalMethodsForView(methods, isTeacherMode = false) {
  const list = Array.isArray(methods) ? methods : [];
  if (isTeacherMode) {
    return list;
  }

  const studentSafeMethods = list
    .filter((method) => {
      if (!method || typeof method !== 'object') return false;
      const name = typeof method.name === 'string' ? method.name : '';
      return !OUT_OF_SPEC_CH1_PRACTICAL_RE.test(name);
    })
    .map((method) => {
      const rawSteps = Array.isArray(method.procedure_steps) ? method.procedure_steps : [];
      const cleanSteps = rawSteps.filter(
        (step) => typeof step === 'string' && !OUT_OF_SPEC_CH1_PRACTICAL_RE.test(step)
      );
      const rawSummary = typeof method.summary === 'string' ? method.summary : '';
      const cleanSummary = OUT_OF_SPEC_CH1_PRACTICAL_RE.test(rawSummary)
        ? STUDENT_DEFAULT_PRACTICAL_METHOD.summary
        : rawSummary;

      return {
        ...method,
        summary: cleanSummary,
        procedure_steps:
          cleanSteps.length > 0 ? cleanSteps : STUDENT_DEFAULT_PRACTICAL_METHOD.procedure_steps,
        accuracy_notes: STUDENT_SPEC_1_5_ACCURACY_TIPS,
      };
    });

  if (studentSafeMethods.length === 0) {
    return [STUDENT_DEFAULT_PRACTICAL_METHOD];
  }

  return studentSafeMethods;
}
