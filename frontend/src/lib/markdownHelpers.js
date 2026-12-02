/**
 * Pure utilities for secure, accessible Markdown rendering and WCAG 2.1 AA
 * contrast verification inside EDUVLE's dark physics studio.
 */

export const EDUVLE_DARK_SURFACES = Object.freeze({
  canvas: '#050505',
  dock: '#0A0A0A',
  surface: '#0D0D0D',
  elevated: '#141414',
});

export const EDUVLE_CONTRAST_TOKENS = Object.freeze({
  textStrong: '#FFFFFF',
  textBody: '#C8CDD5',
  textSecondary: '#D1D5DB',
  textSecondaryAA: '#A1A9B7',
  textMutedAA: '#8F97A5',
  accentGreen: '#00D4AA',
  accentOrange: '#FF6B35',
  accentPurpleText: '#A79BFF',
});

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/**
 * Validate and sanitize Markdown link URLs against an explicit safe-scheme
 * allow-list (`http:`, `https:`, `mailto:`, `#fragment`, or single-slash
 * relative paths `/`, `./`, `../`). Blocks `javascript:`, `data:`, `vbscript:`,
 * protocol-relative `//`, and control-character obfuscation.
 *
 * @param {unknown} rawHref
 * @returns {string | null}
 */
export function sanitizeMarkdownHref(rawHref) {
  if (typeof rawHref !== 'string') return null;
  // Strip ASCII control characters and surrounding whitespace before checking scheme
  // eslint-disable-next-line no-control-regex
  const cleaned = rawHref.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return null;

  // Reject protocol-relative URLs (e.g. //evil.example)
  if (cleaned.startsWith('//')) return null;

  // Allow safe same-page anchors and explicit relative paths
  if (
    cleaned.startsWith('#') ||
    cleaned.startsWith('/') ||
    cleaned.startsWith('./') ||
    cleaned.startsWith('../')
  ) {
    return cleaned;
  }

  try {
    const parsed = new URL(cleaned, 'https://eduvle.local');
    // If the input had a scheme (before first `/`, `?`, `#`), verify it against the allow-list
    const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned);
    if (hasExplicitScheme) {
      return ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol) ? cleaned : null;
    }
    return cleaned;
  } catch {
    return null;
  }
}

/**
 * Return true if the sanitized href points to an external http(s) origin.
 *
 * @param {string | null} href
 * @returns {boolean}
 */
export function isExternalHttpHref(href) {
  if (typeof href !== 'string') return false;
  return /^https?:\/\//i.test(href);
}

/**
 * Shift a Markdown heading level (1..6) by `offset` and clamp to `h2`..`h6`
 * so embedded Lesson Studio cards and AI Tutor bubbles never emit a duplicate `<h1>`.
 *
 * @param {number} level
 * @param {number} [offset=0]
 * @returns {'h2' | 'h3' | 'h4' | 'h5' | 'h6'}
 */
export function resolveShiftedHeadingTag(level, offset = 0) {
  const numericLevel = Number.isFinite(Number(level)) ? Math.trunc(Number(level)) : 2;
  const numericOffset = Number.isFinite(Number(offset)) ? Math.trunc(Number(offset)) : 0;
  const clamped = Math.min(6, Math.max(2, numericLevel + numericOffset));
  return /** @type {'h2' | 'h3' | 'h4' | 'h5' | 'h6'} */ (`h${clamped}`);
}

function hexToRgb(hex) {
  if (typeof hex !== 'string') {
    throw new Error(`Invalid hex color: ${String(hex)}`);
  }
  const normalized = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`Expected 6-digit hex color, got "${hex}"`);
  }
  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Compute WCAG 2.1 contrast ratio (1..21) between two 6-digit hex colors.
 *
 * @param {string} hexA
 * @param {string} hexB
 * @returns {number}
 */
export function contrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}
