import { test, expect } from '@playwright/test';
import {
  CHAPTER_1_ROUTE,
  installDiagnostics,
  installOpenPreviewCurriculumMocks,
  assertZeroRuntimeErrors,
  assertNoHorizontalOverflow,
} from './helpers/studioFixtures';

const IS_OPEN_PREVIEW_BUILD = process.env.VITE_OPEN_PREVIEW_MODE === 'true';

test.describe('Open Preview Mode (VITE_OPEN_PREVIEW_MODE=true)', () => {
  test.beforeEach(async ({ page }) => {
    installDiagnostics(page);
  });

  test('unauthenticated guest reaches /dashboard, Chapter 1 Block 1, Practicals Ramp Lab, and /dev/ramp-lab with zero 401/403 calls', async ({
    page,
  }) => {
    test.skip(
      !IS_OPEN_PREVIEW_BUILD,
      'Runs only when VITE_OPEN_PREVIEW_MODE=true is set.'
    );

    const { forbiddenRequests } = await installOpenPreviewCurriculumMocks(page);

    // 1. Public Hero CTA routes straight to /dashboard in Open Preview Mode
    await page.goto('/');
    await page.getByRole('link', { name: /Open Chapter 1 Studio/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome to your Dashboard/i })
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /Open Preview Mode/i })).toBeVisible();
    await expect(page.getByText('Teacher / Dev')).toHaveCount(0);

    // 2. Chapter 1 Block 1 renders cleanly; Tutor prompt stays local (zero /api/tutor calls)
    await page.goto(CHAPTER_1_ROUTE);
    await expect(page.getByText('Part 1 of 4')).toBeVisible();
    await expect(page.locator('.katex .mfrac').first()).toBeVisible();
    const tutorInput = page.getByLabel('Ask your tutor a question');
    await tutorInput.fill('How do I find speed from a distance-time graph?');
    await page.getByRole('button', { name: 'Send question to tutor' }).click();
    await expect(page.getByText('Sign in to chat live with the AI Tutor.')).toBeVisible();

    // 3. Practicals tab loads embedded Spec 1.5 Ramp Lab
    const stepper = page.getByRole('tablist', { name: 'Chapter learning sequence' });
    await stepper.getByRole('tab', { name: /Practical/i }).click();
    await expect(page.getByRole('navigation', { name: 'Practical 3-step workflow' })).toBeVisible();

    // 4. Quiz tab (via IconRail, since ChapterTopStepper is tucked during Ramp Lab) shows calm sign-in notice without calling /api/quiz or /api/grade
    await page.getByRole('button', { name: 'Quiz', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Sign in to take the Chapter Quiz/i })).toBeVisible();

    // 5. Standalone /dev/ramp-lab opens cleanly without login
    await page.goto('/dev/ramp-lab');
    await expect(page).toHaveURL(/\/dev\/ramp-lab$/);
    await expect(page.getByRole('navigation', { name: 'Practical 3-step workflow' })).toBeVisible();
    await expect(page.getByText('Teacher / Dev')).toHaveCount(0);

    // 6. /auth remains directly reachable for admin / student sign-in
    await page.goto('/auth');
    await expect(page.getByRole('heading', { level: 1, name: /Sign in to EDUVLE/i })).toBeVisible();

    expect(
      forbiddenRequests,
      `Unexpected protected API/RLS calls: ${forbiddenRequests.join(', ')}`
    ).toEqual([]);
    await assertNoHorizontalOverflow(page);
    assertZeroRuntimeErrors(page);
  });
});
