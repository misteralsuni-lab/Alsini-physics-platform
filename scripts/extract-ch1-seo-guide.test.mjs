import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_REPO_ROOT,
  generateChapter1SeoArtifacts,
  validateStudentSafeHtml,
} from './extract-ch1-seo-guide.mjs';

test('extracts all published Chapter 1 student-safe objectives (1.3-1.10) and vocabulary', () => {
  const { data } = generateChapter1SeoArtifacts({ write: false });
  assert.deepEqual(
    data.objectives.map((o) => o.ref),
    ['1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9', '1.10']
  );
  assert.ok(data.vocabulary.length >= 5, 'Expected at least 5 key vocabulary rows');
  assert.ok(data.foundationBullets.length === 4, 'Expected 4 foundation bullets');
  assert.ok(data.practicalSteps.length === 5, 'Expected 5 Spec 1.5 practical steps');
  assert.ok(data.examinerHighlights.length >= 3, 'Expected examiner highlights');
});

test('generated HTML is strictly zero-inline-script and CSP script-src self compliant', () => {
  const { html } = generateChapter1SeoArtifacts({ write: false });
  assert.deepEqual(validateStudentSafeHtml(html), []);
  assert.doesNotMatch(html, /<script\b/i);
  assert.doesNotMatch(html, /<style\b/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /javascript:/i);
  assert.match(html, /<link rel="stylesheet" href="\/guides\/chapter-1-guide\.css" \/>/);
});

test('enforces strict Edexcel 4XPH1 Chapter 1 boundary and Student Scannability Standard', () => {
  const { html } = generateChapter1SeoArtifacts({ write: false });
  assert.doesNotMatch(html, /\b50\s*hz\b|\bhz\b|\bfrequency\b/i);
  assert.doesNotMatch(html, /ticker[- ]?timer|10-space|dot[- ]space/i);
  assert.doesNotMatch(html, /\bI Do\b|\bWe Do\b|\bYou Do\b|\bMWB Check\b|\bDecision gate\b/i);
  assert.doesNotMatch(html, /\u2014/);
  assert.doesNotMatch(html, /\\text\{|\\dfrac\{|\\times\b/, 'No raw LaTeX commands may leak into static HTML');
  assert.match(html, /<mfrac>/, 'Expected stacked MathML fractions');
});

test('includes Modern Web Guidance semantics, accessibility landmarks, and sign-in-only studio gates', () => {
  const { html } = generateChapter1SeoArtifacts({ write: false });
  const h1Matches = html.match(/<h1\b/gi) || [];
  assert.equal(h1Matches.length, 1, 'Expected exactly one <h1>');
  assert.match(html, /<a href="#guide-title" class="skip-link visually-hidden">/);
  assert.match(html, /<h1 id="guide-title" tabindex="-1"/);
  assert.match(html, /<nav aria-label="Primary">/);
  assert.match(html, /<nav class="breadcrumb" aria-label="Breadcrumb">/);
  assert.match(html, /<nav class="toc-nav" aria-label="On this page">/);
  assert.match(html, /<details class="self-check">/);
  assert.match(html, /AI Physics Tutor/);
  assert.match(html, /Deep Chapter 1 Quiz/);
  assert.match(html, /href="\/auth"/);
  assert.doesNotMatch(html, /alsini-physics-backend\.onrender\.com/);
});

test('robots.txt and sitemap.xml drafts index only public routes and block auth/dashboard/dev', () => {
  const { robotsTxt, sitemapXml } = generateChapter1SeoArtifacts({ write: false });
  assert.match(robotsTxt, /^Allow: \/guides\/$/m);
  assert.match(robotsTxt, /^Disallow: \/auth$/m);
  assert.match(robotsTxt, /^Disallow: \/update-password$/m);
  assert.match(robotsTxt, /^Disallow: \/dashboard$/m);
  assert.match(robotsTxt, /^Disallow: \/dev\/$/m);
  assert.match(robotsTxt, /^Sitemap: https:\/\/eduvle\.vercel\.app\/sitemap\.xml$/m);

  assert.match(sitemapXml, /<loc>https:\/\/eduvle\.vercel\.app\/<\/loc>/);
  assert.match(
    sitemapXml,
    /<loc>https:\/\/eduvle\.vercel\.app\/guides\/chapter-1-movement-and-position\/<\/loc>/
  );
  assert.match(sitemapXml, /<loc>https:\/\/eduvle\.vercel\.app\/privacy<\/loc>/);
  assert.doesNotMatch(sitemapXml, /\/auth|\/dashboard|\/dev\//);
});

test('generated static files on disk match deterministic extractor output', () => {
  const { html, robotsTxt, sitemapXml, outputs } = generateChapter1SeoArtifacts({
    repoRoot: DEFAULT_REPO_ROOT,
    write: false,
  });
  assert.equal(fs.readFileSync(outputs.guideHtmlPath, 'utf8'), html);
  assert.equal(fs.readFileSync(outputs.robotsPath, 'utf8'), robotsTxt);
  assert.equal(fs.readFileSync(outputs.sitemapPath, 'utf8'), sitemapXml);
  assert.ok(
    fs.existsSync(path.join(DEFAULT_REPO_ROOT, 'frontend', 'public', 'guides', 'chapter-1-guide.css'))
  );
});
