import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, '..', '..');

export const CHAPTER_1_UNIT_ID = '2cf312d3-0f4b-4339-84f3-97b10b2907ea';
export const CHAPTER_1_ID = 'b95f8fac-355e-4037-bc1f-2d3b2bf77140';
export const CHAPTER_1_LESSON_ID = '11111111-1111-4111-8111-111111111101';
export const CHAPTER_1_ROUTE = `/dashboard/unit/${CHAPTER_1_UNIT_ID}/chapter/${CHAPTER_1_ID}`;

const TEST_STUDENT_ID = '00000000-0000-4000-8000-000000000001';

function readSupabaseUrlFromEnv() {
  if (process.env.VITE_SUPABASE_URL) return process.env.VITE_SUPABASE_URL.trim();
  const envPath = path.join(FRONTEND_DIR, '.env.local');
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    const match = raw.match(/^\s*VITE_SUPABASE_URL\s*=\s*(.+)\s*$/m);
    if (match?.[1]) {
      return match[1].trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return 'https://miezybwngeqdyqvvqcrl.supabase.co';
}

function getSupabaseStorageKey() {
  try {
    const host = new URL(readSupabaseUrlFromEnv()).hostname;
    const projectRef = host.split('.')[0] || 'local';
    return `sb-${projectRef}-auth-token`;
  } catch {
    return 'sb-local-auth-token';
  }
}

function createSyntheticTestJwt() {
  const toBase64Url = (obj) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url({ alg: 'HS256', typ: 'JWT' });
  const payload = toBase64Url({
    aud: 'authenticated',
    exp: now + 60 * 60 * 24,
    iat: now,
    sub: TEST_STUDENT_ID,
    email: 'student.e2e@example.edu',
    role: 'authenticated',
    app_metadata: { provider: 'email', providers: ['email'], role: 'student' },
    user_metadata: { full_name: 'E2E Student' },
  });
  return `${header}.${payload}.e2e-stub-signature`;
}

export const FIXTURE_UNITS = [
  {
    id: CHAPTER_1_UNIT_ID,
    title: 'Unit 1: Forces and Motion',
    created_at: '2026-01-01T00:00:00Z',
  },
];

export const FIXTURE_CHAPTERS = [
  {
    id: CHAPTER_1_ID,
    unit_id: CHAPTER_1_UNIT_ID,
    title: 'Movement and Position',
    slug: 'movement-and-position',
    chapter_number: 1,
    created_at: '2026-01-01T00:00:00Z',
    specification_points: [{ id: 'sp-1-3', is_physics_only: false }],
  },
  {
    id: '22222222-2222-4222-8222-222222222202',
    unit_id: CHAPTER_1_UNIT_ID,
    title: 'Forces, Movement, Shape and Momentum',
    slug: 'forces-movement-shape-momentum',
    chapter_number: 2,
    created_at: '2026-01-02T00:00:00Z',
    specification_points: [{ id: 'sp-1-11', is_physics_only: false }],
  },
];

export const FIXTURE_LESSON = {
  id: CHAPTER_1_LESSON_ID,
  chapter_id: CHAPTER_1_ID,
  title: 'Movement and Position',
  spec_refs: ['1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9', '1.10'],
  is_published: true,
  created_at: '2026-01-01T00:00:00Z',
};

export const FIXTURE_BLOCKS = [
  {
    id: 'blk-ch1-1',
    chapter_id: CHAPTER_1_ID,
    lesson_id: CHAPTER_1_LESSON_ID,
    block_index: 1,
    slug: 'distance-time-and-speed',
    title: 'Distance-Time Graphs & Average Speed (Spec 1.3–1.4)',
    spec_refs: ['1.3', '1.4'],
    xp_value: 25,
    metadata: {
      citation_id: 'BLK-01',
      foundation:
        '- **Average speed:** Total distance moved divided by time taken, $v = \\dfrac{s}{t}$.\n- **Distance-time gradient:** A steeper straight line means a higher steady speed; a horizontal line means the object is stationary.',
      vocabulary: [
        { term: 'Average speed', definition: 'Total distance moved divided by total time taken ($\\text{m/s}$).' },
        { term: 'Gradient', definition: 'Vertical change divided by horizontal change on a graph.' },
      ],
    },
    examiner_alerts: [
      {
        alert_id: 'EXM-1.4',
        spec_refs: ['1.4'],
        source_citation: '4PH1/1PR',
        verbatim_text: 'Always write the formula and show substitution with units to earn method marks.',
      },
    ],
  },
  {
    id: 'blk-ch1-2',
    chapter_id: CHAPTER_1_ID,
    lesson_id: CHAPTER_1_LESSON_ID,
    block_index: 2,
    slug: 'practical-and-acceleration',
    title: 'Investigating Motion & Acceleration (Spec 1.5–1.6)',
    spec_refs: ['1.5', '1.6'],
    xp_value: 25,
    metadata: {
      citation_id: 'BLK-02',
      foundation:
        '- **Acceleration:** Rate of change of velocity, $a = \\dfrac{v - u}{t}$, measured in $\\text{m/s}^2$.\n- **Ramp practical:** Measure distance with a metre ruler and time with a stopwatch or light gates across repeat trials.',
      vocabulary: [
        { term: 'Acceleration', definition: 'Change in velocity divided by time taken ($\\text{m/s}^2$).' },
      ],
    },
    examiner_alerts: [],
  },
  {
    id: 'blk-ch1-3',
    chapter_id: CHAPTER_1_ID,
    lesson_id: CHAPTER_1_LESSON_ID,
    block_index: 3,
    slug: 'velocity-time-graphs',
    title: 'Velocity-Time Graphs: Gradient & Area (Spec 1.7–1.9)',
    spec_refs: ['1.7', '1.8', '1.9'],
    xp_value: 25,
    metadata: {
      citation_id: 'BLK-03',
      foundation:
        '- **Gradient of a $v$-$t$ graph:** Equals acceleration.\n- **Area under a $v$-$t$ graph:** Equals distance travelled.',
      vocabulary: [
        { term: 'Area under v-t graph', definition: 'Distance travelled, found by splitting into rectangles and triangles.' },
      ],
    },
    examiner_alerts: [],
  },
  {
    id: 'blk-ch1-4',
    chapter_id: CHAPTER_1_ID,
    lesson_id: CHAPTER_1_LESSON_ID,
    block_index: 4,
    slug: 'uniform-acceleration',
    title: 'Uniform Acceleration Equation (Spec 1.10)',
    spec_refs: ['1.10'],
    xp_value: 25,
    metadata: {
      citation_id: 'BLK-04',
      foundation:
        '- **Uniform acceleration:** $v^2 = u^2 + (2 \\times a \\times s)$ links initial speed, final speed, acceleration, and distance when acceleration is constant.',
      vocabulary: [
        { term: 'Uniform acceleration', definition: 'Constant acceleration over the motion interval.' },
      ],
    },
    examiner_alerts: [],
  },
];

export const FIXTURE_RESOURCES = [
  {
    id: 'res-ch1-practical',
    chapter_id: CHAPTER_1_ID,
    resource_type: 'practical',
    title: 'Practical: Investigating the Motion of a Toy Car on a Ramp',
    content: {
      apparatus: ['Ramp', 'Toy car', 'Metre ruler', 'Stopwatch', 'Light gates and data logger'],
      method: [
        'Set the ramp to a fixed vertical height measured with a metre ruler and set square.',
        'Release the toy car from rest at the start line and time it across the marked distance.',
        'Repeat three times, omit anomalies, and calculate the mean time.',
      ],
    },
  },
  {
    id: 'res-ch1-worksheet',
    chapter_id: CHAPTER_1_ID,
    resource_type: 'worksheet',
    title: 'Chapter 1 Movement and Position Worksheet',
    content: {
      formulae: ['v = s / t', 'a = (v - u) / t'],
      key_concepts: ['Average speed', 'Distance-time graphs', 'Velocity-time graphs'],
    },
  },
];

/**
 * Attach console/pageerror/network diagnostics to a Playwright page.
 */
export function installDiagnostics(page) {
  const diag = { consoleErrors: [], pageErrors: [], failedResponses: [] };
  page.__diag = diag;

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      diag.consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    diag.pageErrors.push(err.message);
  });

  page.on('response', (res) => {
    if (res.status() >= 400) {
      diag.failedResponses.push({ url: res.url(), status: res.status() });
    }
  });

  return diag;
}

export function assertZeroRuntimeErrors(page, { allowPaths = [] } = {}) {
  const diag = page.__diag;
  if (!diag) return;

  const isBenignConsole = (text) =>
    /favicon\.ico/i.test(text) ||
    /Download the React DevTools/i.test(text) ||
    /WebGL/i.test(text) ||
    /practical-media/i.test(text);

  const realConsole = diag.consoleErrors.filter((msg) => !isBenignConsole(msg));
  const realPageErrors = diag.pageErrors.filter((msg) => !isBenignConsole(msg));
  const realFailedResponses = diag.failedResponses.filter(({ url }) => {
    if (/favicon\.ico/i.test(url) || /practical-media/i.test(url)) return false;
    return !allowPaths.some((pat) => pat.test(url));
  });

  expect(realPageErrors, `Unexpected page errors: ${JSON.stringify(realPageErrors)}`).toEqual([]);
  expect(realConsole, `Unexpected console errors: ${JSON.stringify(realConsole)}`).toEqual([]);
  expect(
    realFailedResponses,
    `Unexpected HTTP 4xx/5xx responses: ${JSON.stringify(realFailedResponses)}`
  ).toEqual([]);
}

/**
 * Verify page has no unwanted horizontal overflow at the active viewport.
 */
export async function assertNoHorizontalOverflow(page, tolerancePx = 2) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Horizontal overflow detected: scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`
  ).toBeLessThanOrEqual(metrics.clientWidth + tolerancePx);
}

/**
 * Install deterministic Supabase Auth + Chapter 1 REST + AI Tutor fixtures so
 * headless Chromium tests exercise the real Studio Shell, Learning Blocks, and
 * Ramp Lab without external network flake or live account credentials.
 */
export async function installMockStudioSession(page) {
  const storageKey = getSupabaseStorageKey();
  const accessToken = createSyntheticTestJwt();
  const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60 * 24;

  const sessionPayload = {
    access_token: accessToken,
    refresh_token: 'e2e-refresh-token',
    token_type: 'bearer',
    expires_in: 86400,
    expires_at: expiresAt,
    user: {
      id: TEST_STUDENT_ID,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'student.e2e@example.edu',
      app_metadata: { provider: 'email', providers: ['email'], role: 'student' },
      user_metadata: { full_name: 'E2E Student' },
      created_at: '2026-01-01T00:00:00Z',
    },
  };

  await page.addInitScript(
    ({ key, payload }) => {
      window.localStorage.setItem(key, JSON.stringify(payload));
    },
    { key: storageKey, payload: sessionPayload }
  );

  // Maintain in-memory progress table across upserts within a test
  const progressRows = new Map();

  await page.route('**/auth/v1/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/user')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(sessionPayload.user),
      });
      return;
    }
    if (url.includes('/logout')) {
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sessionPayload),
    });
  });

  await page.route('**/rest/v1/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();
    const accept = (req.headers()['accept'] || '').toLowerCase();
    const wantsSingle = accept.includes('application/vnd.pgrst.object+json');

    const fulfillJson = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });

    if (url.includes('/rest/v1/units')) {
      await fulfillJson(FIXTURE_UNITS);
      return;
    }
    if (url.includes('/rest/v1/chapters')) {
      await fulfillJson(FIXTURE_CHAPTERS);
      return;
    }
    if (url.includes('/rest/v1/lessons')) {
      await fulfillJson([FIXTURE_LESSON]);
      return;
    }
    if (url.includes('/rest/v1/learning_blocks')) {
      await fulfillJson(FIXTURE_BLOCKS);
      return;
    }
    if (url.includes('/rest/v1/resources')) {
      await fulfillJson(FIXTURE_RESOURCES);
      return;
    }
    if (url.includes('/rest/v1/specification_points')) {
      await fulfillJson([{ id: 'sp-1-3' }]);
      return;
    }
    if (url.includes('/rest/v1/student_block_progress')) {
      if (method === 'POST' || method === 'PATCH') {
        let body = {};
        try {
          body = req.postDataJSON() || {};
        } catch {
          body = {};
        }
        const row = Array.isArray(body) ? body[0] : body;
        if (row?.block_id) {
          progressRows.set(row.block_id, row);
        }
        await fulfillJson(wantsSingle ? row : [row], 200);
        return;
      }
      await fulfillJson(Array.from(progressRows.values()));
      return;
    }
    if (url.includes('/rest/v1/resource_assets')) {
      await fulfillJson([]);
      return;
    }

    await fulfillJson([]);
  });

  await page.route('**/api/tutor**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        response:
          '- **Formula:** $v = \\dfrac{s}{t}$.\n- **Check:** Divide total distance by total time taken.\n\nWhat speed do you get if $s = 6.0\\text{ m}$ and $t = 3.0\\text{ s}$?',
        sources: [],
      }),
    });
  });

  return { sessionPayload, progressRows };
}

/**
 * Install unauthenticated Open Preview Mode mocks: serves ONLY public
 * curriculum catalog tables and returns 401/403 on private student tables
 * or authenticated FastAPI endpoints so any accidental guest call fails QA.
 */
export async function installOpenPreviewCurriculumMocks(page) {
  const forbiddenRequests = [];

  await page.route('**/rest/v1/**', async (route) => {
    const url = route.request().url();
    const fulfillJson = (data, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (url.includes('/rest/v1/student_block_progress') || url.includes('/rest/v1/quiz_attempts')) {
      forbiddenRequests.push(url);
      await fulfillJson({ message: 'RLS denied for anon' }, 403);
      return;
    }
    if (url.includes('/rest/v1/units')) return fulfillJson(FIXTURE_UNITS);
    if (url.includes('/rest/v1/chapters')) return fulfillJson(FIXTURE_CHAPTERS);
    if (url.includes('/rest/v1/lessons')) return fulfillJson([FIXTURE_LESSON]);
    if (url.includes('/rest/v1/learning_blocks')) return fulfillJson(FIXTURE_BLOCKS);
    if (url.includes('/rest/v1/resources')) return fulfillJson(FIXTURE_RESOURCES);
    if (url.includes('/rest/v1/specification_points')) return fulfillJson([{ id: 'sp-1-3' }]);
    if (url.includes('/rest/v1/resource_assets')) return fulfillJson([]);
    return fulfillJson([]);
  });

  await page.route('**/api/**', async (route) => {
    forbiddenRequests.push(route.request().url());
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ detail: 'Authentication required' }),
    });
  });

  return { forbiddenRequests };
}
