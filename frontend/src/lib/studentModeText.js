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
