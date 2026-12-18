import { test, expect } from '@playwright/test';
import {
  CHAPTER_1_ROUTE,
  installDiagnostics,
  installMockStudioSession,
  assertZeroRuntimeErrors,
  assertNoHorizontalOverflow,
} from './helpers/studioFixtures';

const IS_OPEN_PREVIEW_BUILD = process.env.VITE_OPEN_PREVIEW_MODE === 'true';

const E2E_EMAIL = process.env.E2E_EMAIL || '';
const E2E_PASSWORD = process.env.E2E_PASSWORD || '';
const HAS_LIVE_CREDENTIALS = Boolean(E2E_EMAIL && E2E_PASSWORD);

// ============================================================================
// 1. PUBLIC LANDING PAGE (/) — Desktop (1440x900), Tablet (1024x768), Mobile (390x844)
// ============================================================================
test.describe('Public Landing Page (/)', () => {
  test.beforeEach(async ({ page }) => {
    installDiagnostics(page);
  });

  test('renders uppercase EDUVLE brand, IGCSE vs A-Level cards, working Kinematics Scope toggle, and zero dead # links', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/EDUVLE \| Edexcel IGCSE Physics Learning Studio/);

    // Uppercase EDUVLE brand in header and footer
    await expect(page.locator('header').getByText('EDUVLE', { exact: true })).toBeVisible();
    await expect(page.locator('footer').getByText('EDUVLE', { exact: true })).toBeVisible();

    // Live IGCSE vs Coming Soon A-Level cards
    await expect(
      page.getByRole('heading', { level: 3, name: 'Edexcel IGCSE Physics' })
    ).toBeVisible();
    await expect(page.getByText(/Live Now/i).first()).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: 'Edexcel A-Level Physics' })
    ).toBeVisible();
    await expect(page.getByText(/Coming Soon/i).first()).toBeVisible();

    // Hero Kinematics Scope interactive toggle (v-t Graph <-> d-t Graph)
    const vtBtn = page.getByRole('button', { name: 'v-t Graph' });
    const dtBtn = page.getByRole('button', { name: 'd-t Graph' });
    await expect(vtBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Gradient a', { exact: true })).toBeVisible();

    await dtBtn.click();
    await expect(dtBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Gradient v', { exact: true })).toBeVisible();

    await vtBtn.click();
    await expect(vtBtn).toHaveAttribute('aria-pressed', 'true');

    // Audit zero dead # links across the entire landing page
    const deadHashLinks = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a[href^="#"]'));
      return links
        .map((a) => ({
          href: a.getAttribute('href'),
          text: (a.textContent || '').trim(),
        }))
        .filter(({ href }) => {
          if (!href || href === '#') return true;
          const targetId = href.slice(1);
          return !document.getElementById(targetId);
        });
    });
    expect(deadHashLinks, `Found dead hash links: ${JSON.stringify(deadHashLinks)}`).toEqual([]);

    await assertNoHorizontalOverflow(page);
    assertZeroRuntimeErrors(page);
  });

  test('reflows cleanly at mobile 390x844 with zero horizontal overflow or console errors', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.locator('header').getByText('EDUVLE', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('footer').getByRole('link', { name: 'Privacy Policy' })).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertZeroRuntimeErrors(page);
  });
});

// ============================================================================
// 2. AUTH PAGE (/auth) & PRIVACY POLICY (/privacy)
// ============================================================================
test.describe('Auth (/auth) & Privacy Policy (/privacy)', () => {
  test.beforeEach(async ({ page }) => {
    installDiagnostics(page);
  });

  test('/auth shows 1-tap Google, 6-digit OTP UI, password fallback, and working /privacy link', async ({
    page,
  }) => {
    await page.goto('/auth');
    await expect(page).toHaveTitle(/Sign In \| EDUVLE/);
    await expect(page.getByRole('heading', { level: 1, name: /Sign in to EDUVLE/i })).toBeVisible();

    // 1-tap Google button and 6-digit Email OTP flow UI
    await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible();
    await expect(page.getByLabel(/Email address/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Send 6-digit code/i })).toBeVisible();

    // Subtle Password fallback toggle
    await page.getByRole('button', { name: /Use password instead/i }).click();
    await expect(page.getByLabel(/^Password$/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Sign in$/i })).toBeVisible();

    // Quiet Privacy Policy link navigates cleanly to /privacy
    const privacyLink = page.getByRole('link', { name: 'Privacy Policy' });
    await expect(privacyLink).toBeVisible();
    await privacyLink.click();

    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page).toHaveTitle(/Privacy & Student Safety \| EDUVLE/);

    await assertNoHorizontalOverflow(page);
    assertZeroRuntimeErrors(page);
  });

  test('/privacy is reachable from Footer, renders accessible landmarks/headings/FAQ, and reflows at 390x844', async ({
    page,
  }) => {
    await page.goto('/');
    const footerPrivacyLink = page.locator('footer').getByRole('link', { name: 'Privacy Policy' });
    await expect(footerPrivacyLink).toBeVisible();
    await footerPrivacyLink.click();

    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page).toHaveTitle(/Privacy & Student Safety \| EDUVLE/);

    // Semantic landmarks and heading hierarchy
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(
      page.getByRole('heading', { level: 1, name: /Plain-English Privacy for Students & Parents/i })
    ).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Privacy page navigation' })).toBeVisible();

    // Zero em dashes in student/public privacy copy
    const mainText = await page.locator('main').innerText();
    expect(mainText).not.toContain('\u2014');

    // Data map table + native <details> FAQ interaction
    const dataTable = page.locator('table');
    await expect(dataTable).toBeVisible();
    await expect(dataTable.locator('caption')).toHaveCount(1);

    const googleFaqSummary = page.locator('summary', {
      hasText: /What happens if a student signs in with Google/i,
    });
    const googleFaqDetails = page.locator('details', { has: googleFaqSummary });
    await expect(googleFaqDetails).not.toHaveAttribute('open', '');
    await googleFaqSummary.click();
    await expect(googleFaqDetails).toHaveAttribute('open', '');

    // Back to EDUVLE link works cleanly
    const backLink = page.getByRole('link', { name: /Back to EDUVLE/i });
    await expect(backLink).toBeVisible();

    await assertNoHorizontalOverflow(page);

    // Mobile 390x844 check
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page);

    await backLink.click();
    await expect(page).toHaveURL(/\/$/);
    assertZeroRuntimeErrors(page);
  });
});

// ============================================================================
// 3. UNAUTHENTICATED ROUTE PROTECTION & OPEN PREVIEW MODE GUARD
// ============================================================================
test.describe('Unauthenticated Route Protection', () => {
  test.beforeEach(async ({ page }) => {
    installDiagnostics(page);
  });

  test('default mode redirects unauthenticated /dashboard, Chapter 1, and /dev/ramp-lab to /auth', async ({
    page,
  }) => {
    test.skip(
      IS_OPEN_PREVIEW_BUILD,
      'Skipped when running under VITE_OPEN_PREVIEW_MODE=true.'
    );

    for (const protectedPath of ['/dashboard', CHAPTER_1_ROUTE, '/dev/ramp-lab']) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/auth$/);
      await expect(
        page.getByRole('heading', { level: 1, name: /Sign in to EDUVLE/i })
      ).toBeVisible();

      // Never expose Studio, Teacher, or Admin controls when unauthenticated
      await expect(page.getByText('Teacher / Dev')).toHaveCount(0);
      await expect(page.getByText('Studio Settings')).toHaveCount(0);
    }

    assertZeroRuntimeErrors(page);
  });
});

// ============================================================================
// 4. STUDIO SHELL, CHAPTER 1 LEARNING BLOCKS & SPEC 1.5 RAMP LAB (Deterministic)
//    Runs on both desktop (1440x900) and tablet (1024x768) projects
// ============================================================================
test.describe('Studio Shell, Chapter 1 Learning Blocks & Spec 1.5 Ramp Lab', () => {
  test.beforeEach(async ({ page }) => {
    installDiagnostics(page);
    await installMockStudioSession(page);
  });

  test('Studio Shell mounts cleanly with Command Palette, Tutor dock toggle, and Settings', async ({
    page,
  }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveTitle(/Physics Studio \| EDUVLE/);
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome to your Dashboard/i })
    ).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Primary studio navigation' })).toBeVisible();

    // Enter Chapter 1 from Dashboard Home
    await page.getByRole('button', { name: /Open Movement and Position/i }).click();
    await expect(page).toHaveURL(new RegExp(CHAPTER_1_ROUTE));

    // Command Palette opens via button and Ctrl+K
    await page.getByRole('button', { name: 'Open quick jump command palette' }).click();
    const palette = page.getByRole('dialog', { name: 'Quick Jump Command Palette' });
    await expect(palette).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();

    // Tutor dock toggles via TopBar button
    const tutorAside = page.getByRole('complementary', { name: 'AI Physics Tutor dock' });
    await expect(tutorAside).toBeVisible();
    await page.getByRole('button', { name: 'Close AI Tutor dock' }).click();
    await expect(tutorAside).toBeHidden();
    await page.getByRole('button', { name: 'Open AI Tutor dock' }).click();
    await expect(tutorAside).toBeVisible();

    // Student Mode strictly hides Teacher / Dev controls in production preview build
    await expect(page.getByText('Teacher / Dev')).toHaveCount(0);

    // IconRail switches to Settings and back to Lessons
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Studio Settings' })).toBeVisible();
    await page.getByRole('button', { name: 'Lessons', exact: true }).click();
    await expect(page.getByRole('tablist', { name: 'Chapter learning sequence' })).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertZeroRuntimeErrors(page);
  });

  test('Chapter 1 Block 1 renders ScannableMarkdown & KaTeX stacked fractions, switches blocks, and hides internal IDs', async ({
    page,
  }) => {
    await page.goto(CHAPTER_1_ROUTE);

    await expect(page.getByText('Part 1 of 4')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: /Distance-Time Graphs & Average Speed/i })
    ).toBeVisible();

    // ScannableMarkdown & KaTeX \dfrac stacked fraction renders cleanly
    await expect(page.locator('.eduvle-markdown').first()).toBeVisible();
    await expect(page.locator('.katex .mfrac').first()).toBeVisible();

    // Student Mode hides internal citation codes and spec tags
    const mainText = await page.locator('main').innerText();
    expect(mainText).not.toMatch(/\[BLK-01\]/);
    expect(mainText).not.toMatch(/Spec 1\.3/);

    // Toggle View as Page <-> View as Slides and expand Guided Steps disclosure
    await page.getByRole('button', { name: /View as Page/i }).click();
    await expect(page.getByRole('navigation', { name: 'Block stages' })).toBeVisible();

    const guidedSummary = page.locator('summary', { hasText: 'Reveal Guided Steps' });
    const guidedDetails = page.locator('details', { has: guidedSummary });
    await guidedSummary.scrollIntoViewIfNeeded();
    await guidedSummary.click();
    await expect(guidedDetails).toHaveAttribute('open', '');

    // Switch through Parts 2, 3, 4 via ChapterTopStepper
    const stepper = page.getByRole('tablist', { name: 'Chapter learning sequence' });
    await stepper.getByRole('tab', { name: /Investigating Motion/i }).click();
    await expect(page.getByText('Part 2 of 4')).toBeVisible();
    await stepper.getByRole('tab', { name: /Velocity-Time Graphs/i }).click();
    await expect(page.getByText('Part 3 of 4')).toBeVisible();
    await stepper.getByRole('tab', { name: /Uniform Acceleration/i }).click();
    await expect(page.getByText('Part 4 of 4')).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertZeroRuntimeErrors(page);
  });

  test('Practical tab loads embedded Spec 1.5 Ramp Lab (3-step sticky bar, Vary Distance s default, 16:9 + Full Screen, centered Method Sheet)', async ({
    page,
  }) => {
    await page.goto(CHAPTER_1_ROUTE);

    // Open Practical tab
    const stepper = page.getByRole('tablist', { name: 'Chapter learning sequence' });
    await stepper.getByRole('tab', { name: /Practical/i }).click();

    await expect(page.getByRole('navigation', { name: 'Practical 3-step workflow' })).toBeVisible();
    await expect(page.locator('#practical-step-2')).toHaveAttribute('aria-current', 'step');
    await expect(page.locator('#practical-step-4')).toHaveCount(0);

    // Defaults to Vary Distance s (Distance vs. Time) with compact s|h swap + stepper
    await expect(page.locator('#iv-mode-distance')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#iv-stepper-value')).toHaveText('0.80m');
    await expect(page.getByRole('tab', { name: /^d-t$/i })).toHaveAttribute('aria-selected', 'true');

    // Switch to 2D SVG bench via compact View selector and verify 16:9 framing
    await page.locator('#ramp-view-select').selectOption('a');
    await expect(page.locator('#ramp-view-select')).toHaveValue('a');
    const stageBox = await page.locator('#ramp-stage-16x9').boundingBox();
    expect(stageBox).not.toBeNull();
    expect(Math.abs(stageBox.width / stageBox.height - 16 / 9)).toBeLessThan(0.15);

    // Open and dismiss True Full Screen modal <dialog> overlay
    await page.locator('#ramp-fullscreen-btn').click();
    const fullScreenDialog = page.locator('#ramp-fullscreen-dialog');
    await expect(fullScreenDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(fullScreenDialog).toBeHidden();

    // Default Scroll mode at s = 0.80 m: independent vertical scrollbar without shifting #ramp-lab-scroll-root
    const resultsRegion = page.locator('#results-table-scroll');
    await expect(resultsRegion).toBeVisible();
    const initialMetrics = await page.evaluate(() => {
      const root = document.getElementById('ramp-lab-scroll-root');
      const tableWrap = document.getElementById('results-table-scroll');
      const thead = tableWrap?.querySelector('thead');
      return {
        rootScrollTop: root ? root.scrollTop : -1,
        scrollHeight: tableWrap ? tableWrap.scrollHeight : 0,
        clientHeight: tableWrap ? tableWrap.clientHeight : 0,
        theadPosition: thead ? getComputedStyle(thead).position : '',
      };
    });
    expect(initialMetrics.rootScrollTop).toBe(0);
    expect(initialMetrics.scrollHeight).toBeGreaterThan(initialMetrics.clientHeight);
    expect(initialMetrics.theadPosition).toBe('sticky');

    // Release Car at default s = 0.80 m and confirm row 0.80 is auto-scrolled inside #results-table-scroll while outer scroll stays at 0
    const releaseBtn = page.getByRole('button', { name: /Release Car/i });
    await releaseBtn.click();
    await expect(releaseBtn).toBeEnabled({ timeout: 15_000 });
    const after080Metrics = await page.evaluate(() => {
      const root = document.getElementById('ramp-lab-scroll-root');
      const tableWrap = document.getElementById('results-table-scroll');
      const activeRow = tableWrap?.querySelector('tbody tr[data-active-row="true"]');
      const wrapRect = tableWrap?.getBoundingClientRect();
      const rowRect = activeRow?.getBoundingClientRect();
      return {
        rootScrollTop: root ? root.scrollTop : -1,
        activeRowText: activeRow?.textContent || '',
        activeRowVisible:
          Boolean(wrapRect && rowRect) &&
          rowRect.top >= wrapRect.top &&
          rowRect.bottom <= wrapRect.bottom + 2,
      };
    });
    expect(after080Metrics.rootScrollTop).toBe(0);
    expect(after080Metrics.activeRowText).toContain('0.80');
    expect(after080Metrics.activeRowVisible).toBe(true);

    // Switch to Light Gates, step distance from 0.80m to 1.00m, release car, and verify reading in Edexcel Results Table
    await page.getByRole('button', { name: 'Light Gates' }).click();
    await page.locator('#iv-stepper-next').click();
    await expect(page.locator('#iv-stepper-value')).toHaveText('1.00m');
    await releaseBtn.click();
    await expect(releaseBtn).toBeEnabled({ timeout: 15_000 });

    const scrollModeBtn = page.locator('#edexcel-results-scroll-mode-btn');
    const expandToggle = page.locator('#edexcel-results-expand-toggle');
    await expect(scrollModeBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(expandToggle).toHaveAttribute('aria-pressed', 'false');
    await expandToggle.click();
    await expect(expandToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(scrollModeBtn).toHaveAttribute('aria-pressed', 'false');
    const expandedMetrics = await resultsRegion.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }));
    expect(expandedMetrics.scrollHeight).toBeLessThanOrEqual(expandedMetrics.clientHeight + 2);
    await scrollModeBtn.click();
    await expect(scrollModeBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(expandToggle).toHaveAttribute('aria-pressed', 'false');

    const row100 = resultsRegion.locator('tbody tr', { hasText: '1.00' });
    await expect(row100.locator('td button').first()).toContainText(/\d+\.\d+/);

    // Step 3 AO3 Spot the Error Audit unlocks Release Car once both flaws are fixed
    await page.locator('#practical-step-3').click();
    await expect(expandToggle).toBeVisible();
    const step3Metrics = await resultsRegion.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }));
    expect(step3Metrics.scrollHeight).toBeGreaterThan(step3Metrics.clientHeight);
    const auditRelease = page.getByRole('button', { name: /Fix 2 Flaws First|Release Car/i });
    await expect(auditRelease).toBeDisabled();
    await page.getByRole('button', { name: /Fix 1: Tilted/i }).click();
    await page.getByRole('button', { name: /Fix 2: Parallax/i }).click();
    await expect(page.getByRole('button', { name: 'Release Car' })).toBeEnabled();

    // Method Sheet modal opens from centered StudioTopBar trigger & closes with Escape
    await expect(page.locator('header #open-method-sheet-btn')).toBeVisible();
    await page.locator('header #open-method-sheet-btn').click();
    await expect(page.locator('#practical-method-sheet-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#practical-method-sheet-dialog')).toBeHidden();

    await assertNoHorizontalOverflow(page);
    assertZeroRuntimeErrors(page);
  });
});

// ============================================================================
// 5. LIVE AUTHENTICATED SMOKE SUITE (Skipped gracefully unless E2E_EMAIL & E2E_PASSWORD are set)
// ============================================================================
test.describe('Live Authenticated Smoke Suite (Supabase)', () => {
  test.skip(
    !HAS_LIVE_CREDENTIALS,
    'Skipping live Supabase smoke suite: set E2E_EMAIL and E2E_PASSWORD to enable.'
  );

  test.beforeEach(async ({ page }) => {
    installDiagnostics(page);
  });

  test('live login -> Studio Shell -> Block 1 KaTeX \\dfrac & Student Mode -> Practical Ramp Lab', async ({
    page,
  }) => {
    await page.goto('/auth');
    await page.getByRole('button', { name: /Use password instead/i }).click();
    await page.getByLabel(/Email address/i).fill(E2E_EMAIL);
    await page.getByLabel(/^Password$/i).fill(E2E_PASSWORD);
    await page.getByRole('button', { name: /^Sign in$/i }).click();

    await page.waitForURL('**/dashboard**', { timeout: 25_000 });
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible();

    await page.goto(CHAPTER_1_ROUTE);
    await expect(page.locator('.eduvle-markdown').first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.katex .mfrac').first()).toBeVisible({ timeout: 20_000 });

    // Student Mode hides internal citation codes
    const mainText = await page.locator('main').innerText();
    expect(mainText).not.toMatch(/\[(?:BLK|EXM|SRC|FIG)-/);

    // Practical tab loads Spec 1.5 Ramp Lab
    const stepper = page.getByRole('tablist', { name: 'Chapter learning sequence' });
    await stepper.getByRole('tab', { name: /Practical/i }).click();
    await expect(page.getByRole('navigation', { name: 'Practical 3-step workflow' })).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertZeroRuntimeErrors(page);
  });
});
