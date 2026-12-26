import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_REPO_ROOT,
  buildSeoPages,
  validateStudentSafeHtml,
} from './build-seo-pages.mjs';

test('extracts all published Chapter 1 student-safe objectives (1.3-1.10) and vocabulary', () => {
  const { data } = buildSeoPages({ write: false });
  assert.deepEqual(
    data.objectives.map((o) => o.ref),
    ['1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9', '1.10']
  );
  assert.ok(data.vocabulary.length >= 5);
  assert.equal(data.foundationBullets.length, 4);
  assert.equal(data.practicalSteps.length, 5);
  assert.ok(data.examinerHighlights.length >= 3);
});

test('enforces zero executable inline scripts, zero inline style attributes, and strict Ch. 1 boundary', () => {
  const { html } = buildSeoPages({ write: false });
  assert.deepEqual(validateStudentSafeHtml(html), []);
  assert.doesNotMatch(html, /<style\b/i);
  assert.doesNotMatch(html, /\sstyle\s*=/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /javascript:/i);
  assert.doesNotMatch(html, /\b50\s*hz\b|\bhz\b|\bfrequency\b/i);
  assert.doesNotMatch(html, /ticker|10-space|dot[- ]?space/i);
  assert.doesNotMatch(html, /\bforces?\b|\bdrag\b/i);
  assert.doesNotMatch(html, /\u0394\s*[tdsv]|delta[- ]?[tdsv]\b/i);
  assert.doesNotMatch(html, /\u2014/);
  assert.match(html, /<link rel="stylesheet" href="\/topics\/seo\.css" \/>/);
});

test('includes canonical SEO metadata, BreadcrumbList JSON-LD, stacked MathML, and open-preview CTA', () => {
  const { html } = buildSeoPages({ write: false });
  const h1Matches = html.match(/<h1\b/gi) || [];
  assert.equal(h1Matches.length, 1);
  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/eduvle\.vercel\.app\/topics\/movement-and-position\/" \/>/
  );
  assert.match(html, /<script type="application\/ld\+json">/);
  assert.match(html, /"BreadcrumbList"/);
  assert.match(html, /<mfrac>/);
  assert.match(html, /href="\/dashboard">Open Free Interactive Chapter 1 -&gt;<\/a>/);
  assert.match(
    html,
    /No account needed for lessons and virtual labs\. Sign in free for AI hints and past-paper quizzes\./
  );
});

test('robots.txt and sitemap.xml cover public routes and disallow /auth and /dev/', () => {
  const { robotsTxt, sitemapXml } = buildSeoPages({ write: false });
  assert.match(robotsTxt, /^Allow: \/topics\/$/m);
  assert.match(robotsTxt, /^Disallow: \/auth$/m);
  assert.match(robotsTxt, /^Disallow: \/dev\/$/m);
  assert.match(robotsTxt, /^Sitemap: https:\/\/eduvle\.vercel\.app\/sitemap\.xml$/m);

  assert.match(sitemapXml, /<loc>https:\/\/eduvle\.vercel\.app\/<\/loc>/);
  assert.match(
    sitemapXml,
    /<loc>https:\/\/eduvle\.vercel\.app\/topics\/movement-and-position\/<\/loc>/
  );
  assert.match(sitemapXml, /<loc>https:\/\/eduvle\.vercel\.app\/privacy<\/loc>/);
  assert.doesNotMatch(sitemapXml, /\/auth|\/dev\//);
});

test('generated files on disk match deterministic build output', () => {
  const { html, robotsTxt, sitemapXml, outputs } = buildSeoPages({
    repoRoot: DEFAULT_REPO_ROOT,
    write: false,
  });
  assert.equal(fs.readFileSync(outputs.topicHtmlPath, 'utf8'), html);
  assert.equal(fs.readFileSync(outputs.robotsPath, 'utf8'), robotsTxt);
  assert.equal(fs.readFileSync(outputs.sitemapPath, 'utf8'), sitemapXml);
  assert.ok(
    fs.existsSync(path.join(DEFAULT_REPO_ROOT, 'frontend', 'public', 'topics', 'seo.css'))
  );
});
