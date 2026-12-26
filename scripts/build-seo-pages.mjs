#!/usr/bin/env node
/**
 * Build static, student-safe SEO pages, robots.txt, and sitemap.xml.
 *
 * Source of truth: content/lessons/G9-T1-W1-movement-and-position-slides.md
 * Output:
 *   - frontend/public/topics/movement-and-position/index.html
 *   - frontend/public/robots.txt
 *   - frontend/public/sitemap.xml
 *
 * Guardrails enforced fail-closed:
 *   - Zero inline executable <script>, zero inline style attributes, zero on* handlers
 *   - Strict Edexcel 4XPH1 Ch. 1 boundary (Specs 1.3-1.10 only)
 *   - Zero secrets, zero internal IDs ([EQ-...], [BLK-...]), zero delta-t/d/v,
 *     zero em dashes (U+2014), zero forbidden Ch. 1 terms (50 Hz, ticker, force, drag)
 *   - BreadcrumbList JSON-LD emitted as non-executable <script type="application/ld+json">
 *     (data block allowed under CSP script-src 'self')
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
export const DEFAULT_SITE_ORIGIN = 'https://eduvle.vercel.app';
export const TOPIC_PATH = '/topics/movement-and-position/';

const FORBIDDEN_STUDENT_PATTERNS = [
  { id: 'out-of-spec-hz', re: /\b50\s*hz\b|\bhz\b|\bfrequency\b/i },
  { id: 'out-of-spec-ticker', re: /ticker|10-space|dot[- ]?space/i },
  { id: 'out-of-spec-force-drag', re: /\bforces?\b|\bdrag\b|\bF\s*=\s*m\s*a\b|\bmomentum\b|\bwavelength\b|\bspec\s*1\.1\b/i },
  { id: 'delta-notation', re: /\u0394\s*[tdsv]|\\Delta\s*[tdsv]|delta[- ]?[tdsv]\b/i },
  { id: 'teacher-jargon', re: /\bI Do\b|\bWe Do\b|\bYou Do\b|\bMWB Check\b|\bDecision gate\b|<80%|inputs\/edexcel/i },
  { id: 'internal-code', re: /\b(?:EQ|BLK|EXM|WE|PRC|SRC|FIG|TAB|QN|SPEC)-[A-Z0-9.-]+/i },
  { id: 'em-dash', re: /\u2014/ },
];

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanStudentInlineText(raw) {
  let text = String(raw ?? '')
    .replace(/\s*\u2014\s*/g, ': ')
    .replace(/\[(?:EQ|BLK|EXM|WE|PRC|SRC|FIG|TAB|QN|SPEC)-[A-Z0-9.-]+\]/gi, '')
    .replace(/\s*\(\s*\d+\.\d+(?:[\s,–-]+\d+\.\d+)*\s*\)/g, '')
    .trim();

  // Convert simple value+unit LaTeX into crisp plain text (no copy-paste doubling)
  text = text
    .replace(/\$([a-zA-Z])\s*=\s*(-?\d+(?:\.\d+)?)\s*\\text\{\s*([^}]+?)\s*\}\$/g, '$1 = $2 $3')
    .replace(/\$(-?\d+(?:\.\d+)?)\s*\\text\{\s*([^}]+?)\s*\}\$/g, '$1 $2')
    .replace(/\$\\text\{\s*([a-zA-Z/]+)\s*\}\^2\$/g, '$1²')
    .replace(/\$\\text\{\s*([a-zA-Z/]+)\s*\}\$/g, '$1')
    .replace(/\$(\d+(?:\.\d+)?)\$/g, '$1')
    .replace(/\$m\/s\^2\$/g, 'm/s²')
    .replace(/\$([a-zA-Z])_([12])\$/g, '$1$2')
    .replace(/\$([a-zA-Z])\$/g, '$1');

  return text;
}

function formatMathToken(rawLatex) {
  const expr = rawLatex.trim();
  if (/^v\s*=\s*\\dfrac\{s\}\{t\}$/.test(expr)) {
    return '<math display="inline"><mi>v</mi><mo>=</mo><mfrac><mi>s</mi><mi>t</mi></mfrac></math>';
  }
  if (/^t\s*=\s*\\dfrac\{s\}\{v\}$/.test(expr)) {
    return '<math display="inline"><mi>t</mi><mo>=</mo><mfrac><mi>s</mi><mi>v</mi></mfrac></math>';
  }
  if (/^a\s*=\s*\\dfrac\{v\s*-\s*u\}\{t\}$/.test(expr)) {
    return '<math display="inline"><mi>a</mi><mo>=</mo><mfrac><mrow><mi>v</mi><mo>-</mo><mi>u</mi></mrow><mi>t</mi></mfrac></math>';
  }
  if (/^a\s*=\s*\\dfrac\{\\Delta\s*v\}\{\\Delta\s*t\}$/.test(expr)) {
    return '<math display="inline"><mi>a</mi><mo>=</mo><mfrac><mtext>change in velocity</mtext><mtext>time taken</mtext></mfrac></math>';
  }
  if (/^\\text\{speed\}\s*=\s*\\text\{gradient\}\s*=\s*\\dfrac\{\\Delta\s*d\}\{\\Delta\s*t\}$/.test(expr)) {
    return '<math display="inline"><mtext>speed</mtext><mo>=</mo><mtext>gradient</mtext><mo>=</mo><mfrac><mtext>change in distance</mtext><mtext>time taken</mtext></mfrac></math>';
  }
  if (/^\\dfrac\{1\}\{2\}bh$/.test(expr)) {
    return '<math display="inline"><mfrac><mn>1</mn><mn>2</mn></mfrac><mi>b</mi><mi>h</mi></math>';
  }
  if (/^v\^2\s*=\s*u\^2\s*\+\s*\(2\s*\\times\s*a\s*\\times\s*s\)$/.test(expr)) {
    return '<math display="inline"><msup><mi>v</mi><mn>2</mn></msup><mo>=</mo><msup><mi>u</mi><mn>2</mn></msup><mo>+</mo><mo>(</mo><mn>2</mn><mo>&times;</mo><mi>a</mi><mo>&times;</mo><mi>s</mi><mo>)</mo></math>';
  }
  if (/^s\s*=\s*\\dfrac\{v\^2\s*-\s*u\^2\}\{2a\}$/.test(expr)) {
    return '<math display="inline"><mi>s</mi><mo>=</mo><mfrac><mrow><msup><mi>v</mi><mn>2</mn></msup><mo>-</mo><msup><mi>u</mi><mn>2</mn></msup></mrow><mrow><mn>2</mn><mi>a</mi></mrow></mfrac></math>';
  }
  if (/^a\s*=\s*\\dfrac\{v\^2\s*-\s*u\^2\}\{2s\}$/.test(expr)) {
    return '<math display="inline"><mi>a</mi><mo>=</mo><mfrac><mrow><msup><mi>v</mi><mn>2</mn></msup><mo>-</mo><msup><mi>u</mi><mn>2</mn></msup></mrow><mrow><mn>2</mn><mi>s</mi></mrow></mfrac></math>';
  }
  if (/^v\s*=\s*\\sqrt\{u\^2\s*\+\s*2as\}$/.test(expr)) {
    return '<math display="inline"><mi>v</mi><mo>=</mo><msqrt><msup><mi>u</mi><mn>2</mn></msup><mo>+</mo><mn>2</mn><mi>a</mi><mi>s</mi></msqrt></math>';
  }
  if (/^v\s*=\s*\\dfrac\{100\}\{12\.5\}\s*=\s*8\.0\\text\{\s*m\/s\}$/.test(expr)) {
    return '<math display="inline"><mi>v</mi><mo>=</mo><mfrac><mn>100</mn><mn>12.5</mn></mfrac><mo>=</mo><mn>8.0</mn><mspace width="0.25em"/><mtext>m/s</mtext></math>';
  }
  return escapeHtml(expr);
}

export function renderSafeInlineHtml(rawText) {
  const cleaned = cleanStudentInlineText(rawText);
  const tokens = [];
  const withPlaceholders = cleaned.replace(/\$([^$]+)\$/g, (_, latex) => {
    const idx = tokens.length;
    tokens.push(formatMathToken(latex));
    return `__MATH_TOKEN_${idx}__`;
  });

  let escaped = escapeHtml(withPlaceholders);
  escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  escaped = escaped.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  return escaped.replace(/__MATH_TOKEN_(\d+)__/g, (_, i) => tokens[Number(i)]);
}

function parseMarkdownTable(sectionText) {
  const rows = [];
  for (const line of sectionText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) continue;
    const cells = trimmed
      .slice(1, -1)
      .split('|')
      .map((cell) => cell.trim());
    if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) continue;
    rows.push(cells);
  }
  return rows.length > 1 ? rows.slice(1) : [];
}

function parseBullets(sectionText, { excludePatterns = [] } = {}) {
  const items = [];
  for (const line of sectionText.split(/\r?\n/)) {
    const match = line.match(/^\s*-\s+(.+)$/);
    if (!match) continue;
    const content = match[1].trim();
    if (excludePatterns.some((re) => re.test(content))) continue;
    items.push(content);
  }
  return items;
}

function parseOrderedSteps(sectionText) {
  const steps = [];
  for (const line of sectionText.split(/\r?\n/)) {
    const match = line.match(/^\s*\d+\.\s+(.+)$/);
    if (!match) continue;
    steps.push(match[1].trim());
  }
  return steps;
}

export function extractChapter1Data(marpMarkdown) {
  const slides = marpMarkdown.split(/\r?\n---\r?\n/);
  const findSlide = (headingPrefix) =>
    slides.find((slide) =>
      slide
        .split(/\r?\n/)
        .some((line) => line.trim().startsWith(headingPrefix))
    ) || '';

  const objectivesSlide = findSlide('# Learning Objectives');
  const vocabSlide = findSlide('# Key Vocabulary');
  const chunk1Slide = findSlide('# Theory Chunk 1:');
  const chunk2Slide = findSlide('# Theory Chunk 2:');
  const practicalSlide = findSlide('# Practical:');
  const iDoSlide = findSlide('# Modelling Band - I Do:');
  const chunk3Slide = findSlide('# Theory Chunk 3:');
  const synthesisSlide = findSlide('# Slide 20: Synthesis');
  const resourcesSlide = findSlide('## Curriculum Resources');

  const objectives = parseMarkdownTable(objectivesSlide)
    .filter(([ref]) => /^(\*\*)?1\.(3|4|5|6|7|8|9|10)(\*\*)?$/.test(ref))
    .map(([ref, text]) => ({
      ref: ref.replace(/\*/g, '').trim(),
      text: text.trim(),
    }));

  const vocabulary = parseMarkdownTable(vocabSlide).map(([term, definition]) => ({
    term: term.replace(/\*\*/g, '').trim(),
    definition: definition.trim(),
  }));

  const foundationMatch = chunk1Slide.match(
    /<!--\s*student:foundation\s*-->([\s\S]*?)<!--\s*\/student:foundation\s*-->/
  );
  const foundationBullets = foundationMatch ? parseBullets(foundationMatch[1]) : [];

  const chunk1Body = chunk1Slide.replace(
    /<!--\s*student:foundation\s*-->[\s\S]*?<!--\s*\/student:foundation\s*-->/,
    ''
  );
  const teacherGateExclusions = [/MWB Check/i, /Decision gate/i, /<80%/];
  const dtBullets = parseBullets(chunk1Body, { excludePatterns: teacherGateExclusions });
  const chunk2Bullets = parseBullets(chunk2Slide, { excludePatterns: teacherGateExclusions });
  const practicalSteps = parseOrderedSteps(practicalSlide);
  const chunk3Bullets = parseBullets(chunk3Slide, { excludePatterns: teacherGateExclusions });

  const workedExample1Stem =
    parseBullets(iDoSlide).find((b) => /Worked example/i.test(b)) ||
    '**Worked example:** A runner covers $100$ m in $12.5$ s.';
  const workedExample1Steps = parseOrderedSteps(iDoSlide);

  const uniformAccelSection = synthesisSlide.split('### Uniform acceleration method')[1] || '';
  const uniformAccelBullets = parseBullets(
    uniformAccelSection.split('### Homework checklist')[0] || ''
  );

  const examinerSection = resourcesSlide.split('### Examiner Report Highlights')[1] || '';
  const examinerHighlights = parseMarkdownTable(
    examinerSection.split('### Re-run triggers')[0] || ''
  ).map(([spec, note, source]) => ({
    spec: spec.trim(),
    note: note.trim(),
    source: source.trim(),
  }));

  return {
    objectives,
    vocabulary,
    foundationBullets,
    dtBullets,
    chunk2Bullets,
    practicalSteps,
    chunk3Bullets,
    workedExample1Stem,
    workedExample1Steps,
    uniformAccelBullets,
    examinerHighlights,
  };
}

export function validateStudentSafeHtml(html) {
  const failures = [];
  // Allow only non-executable JSON-LD data blocks (<script type="application/ld+json">),
  // rejecting any executable inline or external <script> tag.
  const scriptTags = html.match(/<script\b[^>]*>/gi) || [];
  for (const tag of scriptTags) {
    if (!/^<script\s+type="application\/ld\+json"\s*>$/i.test(tag)) {
      failures.push(`Executable or disallowed <script> tag detected: ${tag}`);
    }
  }
  if (/\son[a-z]+\s*=/i.test(html)) failures.push('Inline event handler attribute detected');
  if (/\sstyle\s*=/i.test(html)) failures.push('Inline style attribute detected');
  if (/javascript:/i.test(html)) failures.push('javascript: URI detected');
  if (/<style\b/i.test(html)) failures.push('Inline <style> block detected');
  if (/\\text\{|\\dfrac\{|\\times\b/.test(html)) failures.push('Raw LaTeX leaked into HTML');

  for (const { id, re } of FORBIDDEN_STUDENT_PATTERNS) {
    const match = html.match(re);
    if (match) {
      failures.push(`Forbidden student content (${id}): "${match[0]}"`);
    }
  }
  return failures;
}

export function buildTopicHtml(data, { siteOrigin = DEFAULT_SITE_ORIGIN } = {}) {
  const origin = siteOrigin.replace(/\/$/, '');
  const canonicalUrl = `${origin}${TOPIC_PATH}`;

  const breadcrumbJsonLd = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'EDUVLE', item: `${origin}/` },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Movement and Position (Chapter 1)',
          item: canonicalUrl,
        },
      ],
    },
    null,
    2
  ).replace(/</g, '\\u003c');

  const renderList = (items, tag = 'ul', cls = 'bullet-list') =>
    `<${tag} class="${cls}">\n${items
      .map((item) => `            <li>${renderSafeInlineHtml(item)}</li>`)
      .join('\n')}\n          </${tag}>`;

  const objectivesRows = data.objectives
    .map(
      (obj) => `                <tr>
                  <th scope="row">${escapeHtml(obj.ref)}</th>
                  <td data-label="Specification Objective">${renderSafeInlineHtml(obj.text)}</td>
                </tr>`
    )
    .join('\n');

  const vocabRows = data.vocabulary
    .map(
      (row) => `                <tr>
                  <th scope="row">${renderSafeInlineHtml(row.term)}</th>
                  <td data-label="Definition">${renderSafeInlineHtml(row.definition)}</td>
                </tr>`
    )
    .join('\n');

  const examinerCards = data.examinerHighlights
    .map(
      (item) => `          <figure class="examiner-card">
            <blockquote>${renderSafeInlineHtml(item.note)}</blockquote>
            <figcaption>Spec ${escapeHtml(item.spec)} &middot; <cite>${escapeHtml(item.source)}</cite></figcaption>
          </figure>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <meta name="theme-color" content="#050505" />
  <title>Movement and Position (Chapter 1) | Edexcel IGCSE Physics 4XPH1 | EDUVLE</title>
  <meta
    name="description"
    content="Student-safe Edexcel IGCSE Physics (4XPH1) Chapter 1 Movement and Position guide covering Spec 1.3 to 1.10: distance-time graphs, average speed, ramp motion practical, acceleration, velocity-time graphs, and uniform acceleration."
  />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="EDUVLE" />
  <meta property="og:title" content="Movement and Position (Chapter 1) | Edexcel IGCSE Physics 4XPH1" />
  <meta
    property="og:description"
    content="Free student-safe Edexcel 4XPH1 Chapter 1 kinematics summary (Specs 1.3 to 1.10) with stacked equations, ramp practical steps, and worked examples."
  />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="Movement and Position (Chapter 1) | Edexcel IGCSE Physics 4XPH1" />
  <meta
    name="twitter:description"
    content="Edexcel IGCSE Physics 4XPH1 Chapter 1 revision guide: d-t graphs, v-t graphs, motion practical, acceleration, and uniform acceleration."
  />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link
    href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap"
    rel="stylesheet"
  />
  <link rel="stylesheet" href="/topics/seo.css" />
  <script type="application/ld+json">
${breadcrumbJsonLd}
  </script>
</head>
<body>
  <a href="#guide-title" class="skip-link visually-hidden">Skip to main content</a>

  <header class="site-header">
    <div class="site-header__inner">
      <a href="/" class="brand-link">
        <svg class="brand-mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2.5" y="2.5" width="19" height="19" rx="4" stroke="currentColor" stroke-opacity="0.4" stroke-width="1.5" />
          <path d="M5.5 14.5C7.5 14.5 8.2 8.5 10.2 8.5C12.2 8.5 12.8 15.5 14.8 15.5C16.8 15.5 17.3 10.5 18.5 10.5" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>EDUVLE</span>
      </a>
      <nav aria-label="Primary">
        <ul class="primary-nav__list">
          <li><a class="primary-nav__link" href="/">Home</a></li>
          <li><a class="primary-nav__link" href="/topics/movement-and-position/" aria-current="page">Chapter 1 Guide</a></li>
          <li><a class="primary-nav__link" href="/privacy">Privacy</a></li>
          <li><a class="btn btn--primary" href="/dashboard">Open Free Interactive Chapter 1 -&gt;</a></li>
        </ul>
      </nav>
    </div>
  </header>

  <main class="guide-main">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <ol class="breadcrumb__list">
        <li><a href="/">EDUVLE</a></li>
        <li aria-hidden="true">/</li>
        <li>Movement and Position (Chapter 1)</li>
      </ol>
    </nav>

    <section class="guide-hero">
      <p class="guide-eyebrow">Edexcel International GCSE Physics (4XPH1) &middot; Unit 1 &middot; Chapter 1</p>
      <h1 id="guide-title" tabindex="-1">Movement and Position Study Guide</h1>
      <p class="guide-hero__lead">
        Student-safe Edexcel IGCSE Physics Chapter 1 summary covering specification objectives 1.3 to 1.10: distance-time graphs, average speed, ramp motion practical, acceleration, velocity-time graphs, and uniform acceleration.
      </p>
      <ul class="meta-chips" aria-label="Chapter scope summary">
        <li class="meta-chip">Specs 1.3 to 1.10</li>
        <li class="meta-chip">4 Core Learning Parts</li>
        <li class="meta-chip">3 Exam Equations</li>
        <li class="meta-chip">1 Core Practical (1.5)</li>
      </ul>
      <div class="hero-actions">
        <a class="btn btn--primary" href="/dashboard">Open Free Interactive Chapter 1 -&gt;</a>
        <a class="btn btn--secondary" href="#equations">Jump to Formula Sheet</a>
      </div>
      <p class="quiet-note">No account needed for lessons and virtual labs. Sign in free for AI hints and past-paper quizzes.</p>
    </section>

    <div class="guide-layout">
      <nav class="toc-nav" aria-label="On this page">
        <h2 class="toc-nav__title">Guide Sections</h2>
        <ol class="toc-nav__list">
          <li><a href="#objectives">1. Specification Scope</a></li>
          <li><a href="#vocabulary">2. Key Vocabulary</a></li>
          <li><a href="#part-1">3. Distance-Time &amp; Speed</a></li>
          <li><a href="#part-2">4. Practical &amp; Acceleration</a></li>
          <li><a href="#part-3">5. Velocity-Time Graphs</a></li>
          <li><a href="#part-4">6. Uniform Acceleration</a></li>
          <li><a href="#equations">7. Formula Summary</a></li>
          <li><a href="#examiner-notes">8. Examiner Insights</a></li>
          <li><a href="#studio-access">9. Interactive Studio &amp; AI Hints</a></li>
        </ol>
      </nav>

      <article class="guide-content">
        <section id="objectives" class="guide-section">
          <p class="section-kicker">Specification Boundary</p>
          <h2>Edexcel 4XPH1 Chapter 1 Learning Objectives</h2>
          <p>Chapter 1 covers strictly kinematics objectives 1.3 through 1.10 from Pearson Edexcel International GCSE Physics (Modular) Unit 1.</p>
          <div class="table-wrapper" tabindex="0" role="region" aria-labelledby="objectives-caption">
            <table class="data-table">
              <caption id="objectives-caption">Edexcel 4XPH1 Chapter 1 Specification Objectives (1.3 to 1.10)</caption>
              <thead>
                <tr>
                  <th scope="col">Ref</th>
                  <th scope="col">Specification Objective</th>
                </tr>
              </thead>
              <tbody>
${objectivesRows}
              </tbody>
            </table>
          </div>
        </section>

        <section id="vocabulary" class="guide-section guide-section--deferred">
          <p class="section-kicker">Core Definitions</p>
          <h2>Key Vocabulary</h2>
          <div class="table-wrapper" tabindex="0" role="region" aria-labelledby="vocab-caption">
            <table class="data-table">
              <caption id="vocab-caption">Chapter 1 Kinematics Key Terms and SI Units</caption>
              <thead>
                <tr>
                  <th scope="col">Term</th>
                  <th scope="col">Definition</th>
                </tr>
              </thead>
              <tbody>
${vocabRows}
              </tbody>
            </table>
          </div>
        </section>

        <section id="part-1" class="guide-section guide-section--deferred">
          <p class="section-kicker">Part 1 &middot; Specs 1.3 &amp; 1.4</p>
          <h2>Distance-Time Graphs and Average Speed</h2>
          <h3>Foundation: Motion Words Before Equations</h3>
          <p>Build a clear picture of four motion quantities before reading graphs:</p>
          ${renderList(data.foundationBullets)}

          <h3>Reading Distance-Time Graphs</h3>
          <div class="equation-box">
            <span class="equation-box__label">Average Speed (Spec 1.4)</span>
            <math display="inline"><mi>v</mi><mo>=</mo><mfrac><mi>s</mi><mi>t</mi></mfrac></math>
          </div>
          ${renderList(data.dtBullets)}

          <div class="worked-example">
            <h3 class="worked-example__title">Worked Example: Average Speed</h3>
            <p>${renderSafeInlineHtml(data.workedExample1Stem)}</p>
            ${renderList(data.workedExample1Steps, 'ol', 'step-list')}
          </div>

          <details class="self-check">
            <summary>Quick Check: A toy car moves 4.5 m in 3.0 s at steady speed. Find its average speed.</summary>
            <p class="self-check__answer">
              Using <math display="inline"><mi>v</mi><mo>=</mo><mfrac><mi>s</mi><mi>t</mi></mfrac><mo>=</mo><mfrac><mn>4.5</mn><mn>3.0</mn></mfrac><mo>=</mo><mn>1.5</mn><mspace width="0.25em"/><mtext>m/s</mtext></math>.
            </p>
          </details>
        </section>

        <section id="part-2" class="guide-section guide-section--deferred">
          <p class="section-kicker">Part 2 &middot; Specs 1.5 &amp; 1.6</p>
          <h2>Motion Practical and Acceleration</h2>
          <div class="equation-box">
            <span class="equation-box__label">Acceleration (Spec 1.6)</span>
            <math display="inline"><mi>a</mi><mo>=</mo><mfrac><mrow><mi>v</mi><mo>-</mo><mi>u</mi></mrow><mi>t</mi></mfrac></math>
          </div>
          ${renderList(data.chunk2Bullets)}

          <h3>Core Practical: Investigating Motion on a Ramp (Spec 1.5)</h3>
          <p>Follow these five fair-test steps using a ramp, toy car or trolley, metre ruler, and stopwatch or light gates:</p>
          ${renderList(data.practicalSteps, 'ol', 'step-list')}

          <details class="self-check">
            <summary>Quick Check: A ball gains speed from 1.0 m/s to 6.0 m/s in 2.5 s. Find its acceleration.</summary>
            <p class="self-check__answer">
              Using <math display="inline"><mi>a</mi><mo>=</mo><mfrac><mrow><mi>v</mi><mo>-</mo><mi>u</mi></mrow><mi>t</mi></mfrac><mo>=</mo><mfrac><mrow><mn>6.0</mn><mo>-</mo><mn>1.0</mn></mrow><mn>2.5</mn></mfrac><mo>=</mo><mn>2.0</mn><mspace width="0.25em"/><msup><mtext>m/s</mtext><mn>2</mn></msup></math>.
            </p>
          </details>
        </section>

        <section id="part-3" class="guide-section guide-section--deferred">
          <p class="section-kicker">Part 3 &middot; Specs 1.7, 1.8 &amp; 1.9</p>
          <h2>Velocity-Time Graphs: Gradient and Area</h2>
          <p>Every straight-line segment on a velocity-time graph tells you both acceleration (gradient) and distance travelled (area under the line).</p>
          ${renderList(data.chunk3Bullets)}

          <details class="self-check">
            <summary>Quick Check: Which graph feature gives acceleration, and which gives distance travelled?</summary>
            <p class="self-check__answer">
              On a velocity-time graph, the <strong>gradient</strong> gives acceleration, and the <strong>area between the line and the time axis</strong> gives distance travelled.
            </p>
          </details>
        </section>

        <section id="part-4" class="guide-section guide-section--deferred">
          <p class="section-kicker">Part 4 &middot; Spec 1.10</p>
          <h2>Uniform Acceleration Equation</h2>
          <div class="equation-box">
            <span class="equation-box__label">Uniform Acceleration (Spec 1.10)</span>
            <math display="inline"><msup><mi>v</mi><mn>2</mn></msup><mo>=</mo><msup><mi>u</mi><mn>2</mn></msup><mo>+</mo><mo>(</mo><mn>2</mn><mo>&times;</mo><mi>a</mi><mo>&times;</mo><mi>s</mi><mo>)</mo></math>
          </div>
          ${renderList(data.uniformAccelBullets)}

          <div class="worked-example">
            <h3 class="worked-example__title">Worked Example: Uniform Acceleration</h3>
            <p>A cyclist accelerates uniformly from 4.0 m/s to 12.0 m/s over a distance of 80 m. Calculate her acceleration.</p>
            <ol class="step-list">
              <li>List knowns: u = 4.0 m/s, v = 12.0 m/s, s = 80 m, a = ?</li>
              <li>State formula: <math display="inline"><msup><mi>v</mi><mn>2</mn></msup><mo>=</mo><msup><mi>u</mi><mn>2</mn></msup><mo>+</mo><mo>(</mo><mn>2</mn><mo>&times;</mo><mi>a</mi><mo>&times;</mo><mi>s</mi><mo>)</mo></math></li>
              <li>Substitute and solve: 144 = 16 + 160a, so <math display="inline"><mi>a</mi><mo>=</mo><mfrac><mn>128</mn><mn>160</mn></mfrac><mo>=</mo><mn>0.80</mn><mspace width="0.25em"/><msup><mtext>m/s</mtext><mn>2</mn></msup></math>.</li>
            </ol>
          </div>
        </section>

        <section id="equations" class="guide-section guide-section--deferred">
          <p class="section-kicker">Formula Sheet</p>
          <h2>Chapter 1 Core Equations</h2>
          <div class="table-wrapper" tabindex="0" role="region" aria-labelledby="formula-caption">
            <table class="data-table">
              <caption id="formula-caption">Edexcel 4XPH1 Chapter 1 Required Equations and SI Units</caption>
              <thead>
                <tr>
                  <th scope="col">Spec</th>
                  <th scope="col">Equation</th>
                  <th scope="col">SI Units</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">1.4</th>
                  <td data-label="Equation"><math display="inline"><mi>v</mi><mo>=</mo><mfrac><mi>s</mi><mi>t</mi></mfrac></math></td>
                  <td data-label="SI Units">v in m/s, s in m, t in s</td>
                </tr>
                <tr>
                  <th scope="row">1.6</th>
                  <td data-label="Equation"><math display="inline"><mi>a</mi><mo>=</mo><mfrac><mrow><mi>v</mi><mo>-</mo><mi>u</mi></mrow><mi>t</mi></mfrac></math></td>
                  <td data-label="SI Units">a in m/s², u and v in m/s, t in s</td>
                </tr>
                <tr>
                  <th scope="row">1.10</th>
                  <td data-label="Equation"><math display="inline"><msup><mi>v</mi><mn>2</mn></msup><mo>=</mo><msup><mi>u</mi><mn>2</mn></msup><mo>+</mo><mo>(</mo><mn>2</mn><mo>&times;</mo><mi>a</mi><mo>&times;</mo><mi>s</mi><mo>)</mo></math></td>
                  <td data-label="SI Units">u and v in m/s, a in m/s², s in m</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section id="examiner-notes" class="guide-section guide-section--deferred">
          <p class="section-kicker">Exam Technique</p>
          <h2>Edexcel Examiner Report Insights</h2>
          <p>Real exam feedback highlighting where candidates most often gain or lose marks in Chapter 1 questions:</p>
          <div class="examiner-list">
${examinerCards}
          </div>
        </section>

        <section id="studio-access" class="signin-gate guide-section--deferred">
          <p class="section-kicker">EDUVLE Interactive Studio</p>
          <h2>Explore Interactive Labs &amp; Free Sign-In Coaching</h2>
          <p>No account needed for lessons and virtual labs. Sign in free for AI hints and past-paper quizzes.</p>
          <div class="signin-grid">
            <div class="signin-card">
              <span class="signin-card__badge signin-card__badge--open">Open Preview</span>
              <h3>Interactive Chapter 1 &amp; Virtual Labs</h3>
              <p>Open interactive distance-time graphs, velocity-time graphs, and the ramp practical lab immediately.</p>
            </div>
            <div class="signin-card">
              <span class="signin-card__badge">Free Sign-In</span>
              <h3>AI Physics Tutor</h3>
              <p>Ask step-by-step questions grounded in Chapter 1 equations, graphs, and mark-scheme wording.</p>
            </div>
            <div class="signin-card">
              <span class="signin-card__badge">Free Sign-In</span>
              <h3>Past-Paper Quizzes</h3>
              <p>Untimed exam-style questions with instant method feedback, equation checks, and progress saving.</p>
            </div>
          </div>
          <div class="hero-actions">
            <a class="btn btn--primary" href="/dashboard">Open Free Interactive Chapter 1 -&gt;</a>
            <a class="btn btn--secondary" href="/auth">Sign In Free for AI Hints &amp; Quizzes</a>
          </div>
        </section>
      </article>
    </div>
  </main>

  <footer class="site-footer">
    <div class="site-footer__inner">
      <p>EDUVLE &middot; Edexcel International GCSE Physics (4XPH1) Learning Studio.</p>
      <ul class="site-footer__links">
        <li><a href="/">Home</a></li>
        <li><a href="/dashboard">Interactive Chapter 1</a></li>
        <li><a href="/auth">Student Sign In</a></li>
        <li><a href="/privacy">Privacy Policy</a></li>
      </ul>
    </div>
  </footer>
</body>
</html>
`;
}

export function buildRobotsTxt({ siteOrigin = DEFAULT_SITE_ORIGIN } = {}) {
  const origin = siteOrigin.replace(/\/$/, '');
  return [
    '# EDUVLE Robots Policy',
    '# Public landing page, static topic guides, and privacy policy are indexable.',
    '# Authentication and internal dev routes stay disallowed.',
    'User-agent: *',
    'Allow: /',
    'Allow: /topics/',
    'Allow: /privacy',
    'Disallow: /auth',
    'Disallow: /update-password',
    'Disallow: /dev/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml({
  siteOrigin = DEFAULT_SITE_ORIGIN,
  lastmod = '2026-12-26',
} = {}) {
  const origin = siteOrigin.replace(/\/$/, '');
  const urls = [
    { loc: `${origin}/`, changefreq: 'weekly', priority: '1.0' },
    { loc: `${origin}${TOPIC_PATH}`, changefreq: 'monthly', priority: '0.9' },
    { loc: `${origin}/privacy`, changefreq: 'yearly', priority: '0.4' },
  ];

  const entries = urls
    .map(
      (u) => `  <url>
    <loc>${escapeHtml(u.loc)}</loc>
    <lastmod>${escapeHtml(lastmod)}</lastmod>
    <changefreq>${escapeHtml(u.changefreq)}</changefreq>
    <priority>${escapeHtml(u.priority)}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

export function buildSeoPages({
  repoRoot = DEFAULT_REPO_ROOT,
  siteOrigin = DEFAULT_SITE_ORIGIN,
  lastmod = '2026-12-26',
  write = true,
} = {}) {
  const sourcePath = path.join(
    repoRoot,
    'content',
    'lessons',
    'G9-T1-W1-movement-and-position-slides.md'
  );
  const marpMarkdown = fs.readFileSync(sourcePath, 'utf8');
  const data = extractChapter1Data(marpMarkdown);
  const html = buildTopicHtml(data, { siteOrigin });

  const violations = validateStudentSafeHtml(html);
  if (violations.length > 0) {
    throw new Error(`Student-safe SEO validation failed:\n- ${violations.join('\n- ')}`);
  }

  const robotsTxt = buildRobotsTxt({ siteOrigin });
  const sitemapXml = buildSitemapXml({ siteOrigin, lastmod });

  const outputs = {
    topicHtmlPath: path.join(
      repoRoot,
      'frontend',
      'public',
      'topics',
      'movement-and-position',
      'index.html'
    ),
    robotsPath: path.join(repoRoot, 'frontend', 'public', 'robots.txt'),
    sitemapPath: path.join(repoRoot, 'frontend', 'public', 'sitemap.xml'),
  };

  if (write) {
    fs.mkdirSync(path.dirname(outputs.topicHtmlPath), { recursive: true });
    fs.writeFileSync(outputs.topicHtmlPath, html, 'utf8');
    fs.writeFileSync(outputs.robotsPath, robotsTxt, 'utf8');
    fs.writeFileSync(outputs.sitemapPath, sitemapXml, 'utf8');
  }

  return { data, html, robotsTxt, sitemapXml, outputs };
}

const isCli =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const originArgIndex = process.argv.indexOf('--origin');
  const siteOrigin =
    originArgIndex !== -1 && process.argv[originArgIndex + 1]
      ? process.argv[originArgIndex + 1]
      : process.env.SITE_ORIGIN || DEFAULT_SITE_ORIGIN;

  const result = buildSeoPages({ siteOrigin, write: true });
  console.log(
    `Built /topics/movement-and-position/ (${result.data.objectives.length} objectives, ${result.data.vocabulary.length} terms) + robots.txt + sitemap.xml`
  );
}
