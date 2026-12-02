import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EDUVLE_DARK_SURFACES,
  EDUVLE_CONTRAST_TOKENS,
  sanitizeMarkdownHref,
  isExternalHttpHref,
  resolveShiftedHeadingTag,
  contrastRatio,
} from './markdownHelpers.js';

describe('markdownHelpers', () => {
  it('allows safe http, https, mailto, anchor, and relative Markdown links', () => {
    assert.equal(sanitizeMarkdownHref('https://example.com/physics'), 'https://example.com/physics');
    assert.equal(sanitizeMarkdownHref('http://127.0.0.1:5173/dashboard'), 'http://127.0.0.1:5173/dashboard');
    assert.equal(sanitizeMarkdownHref('mailto:tutor@example.com'), 'mailto:tutor@example.com');
    assert.equal(sanitizeMarkdownHref('#worked-example'), '#worked-example');
    assert.equal(sanitizeMarkdownHref('/dashboard/unit/1'), '/dashboard/unit/1');
    assert.equal(sanitizeMarkdownHref('./notes.md'), './notes.md');
    assert.equal(sanitizeMarkdownHref('../guide'), '../guide');

    assert.equal(isExternalHttpHref('https://example.com'), true);
    assert.equal(isExternalHttpHref('mailto:tutor@example.com'), false);
    assert.equal(isExternalHttpHref('/dashboard'), false);
  });

  it('blocks dangerous URL schemes, protocol-relative URLs, and control-char obfuscation', () => {
    assert.equal(sanitizeMarkdownHref('javascript:alert(1)'), null);
    assert.equal(sanitizeMarkdownHref('JAVASCRIPT:alert(1)'), null);
    assert.equal(sanitizeMarkdownHref('  java\tscript:alert(1)'), null);
    assert.equal(sanitizeMarkdownHref('java\u0000script:alert(1)'), null);
    assert.equal(sanitizeMarkdownHref('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeMarkdownHref('vbscript:msgbox(1)'), null);
    assert.equal(sanitizeMarkdownHref('//evil.example/payload'), null);
    assert.equal(sanitizeMarkdownHref(''), null);
    assert.equal(sanitizeMarkdownHref(null), null);
  });

  it('shifts and clamps Markdown headings to h2..h6 to avoid duplicate h1 landmarks', () => {
    assert.equal(resolveShiftedHeadingTag(1, 0), 'h2');
    assert.equal(resolveShiftedHeadingTag(2, 0), 'h2');
    assert.equal(resolveShiftedHeadingTag(3, 0), 'h3');
    assert.equal(resolveShiftedHeadingTag(1, 1), 'h2');
    assert.equal(resolveShiftedHeadingTag(3, 1), 'h4');
    assert.equal(resolveShiftedHeadingTag(3, 2), 'h5');
    assert.equal(resolveShiftedHeadingTag(6, 2), 'h6');
  });

  it('guarantees WCAG 2.1 AA (>= 4.5:1) contrast for every text token across all EDUVLE dark surfaces', () => {
    const surfaceEntries = Object.entries(EDUVLE_DARK_SURFACES);
    const textEntries = Object.entries(EDUVLE_CONTRAST_TOKENS);

    for (const [surfaceName, surfaceHex] of surfaceEntries) {
      for (const [tokenName, textHex] of textEntries) {
        const ratio = contrastRatio(textHex, surfaceHex);
        assert.ok(
          ratio >= 4.5,
          `Expected ${tokenName} (${textHex}) on ${surfaceName} (${surfaceHex}) to be >= 4.5:1, got ${ratio.toFixed(2)}:1`
        );
      }
    }

    const bodyOnSurfaceRatio = contrastRatio(
      EDUVLE_CONTRAST_TOKENS.textBody,
      EDUVLE_DARK_SURFACES.surface
    );
    assert.ok(
      bodyOnSurfaceRatio >= 7.0,
      `Expected textBody (${EDUVLE_CONTRAST_TOKENS.textBody}) on surface (#0D0D0D) to meet WCAG AAA (>= 7.0:1), got ${bodyOnSurfaceRatio.toFixed(2)}:1`
    );
  });
});
