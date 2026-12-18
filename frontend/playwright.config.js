import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, defineConfig, devices } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PREVIEW_PORT = Number(process.env.E2E_PORT || 4173);
const FRONTEND_URL = process.env.E2E_BASE_URL || `http://127.0.0.1:${PREVIEW_PORT}`;

function resolveChromiumOptions() {
  const args = [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-background-mode',
  ];

  // Optional Linux container NSS library fallback when present
  const linuxChromeLibs = '/tmp/chromelibs/usr/lib/x86_64-linux-gnu';
  const env =
    process.platform === 'linux' && fs.existsSync(linuxChromeLibs)
      ? { ...process.env, LD_LIBRARY_PATH: linuxChromeLibs }
      : undefined;

  const customExecutable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (customExecutable && fs.existsSync(customExecutable)) {
    return {
      launchOptions: {
        executablePath: customExecutable,
        ...(env ? { env } : {}),
        args,
      },
    };
  }

  // Prefer Playwright's bundled Chromium when installed
  try {
    const bundledPath = chromium.executablePath();
    if (bundledPath && fs.existsSync(bundledPath)) {
      return {
        launchOptions: {
          ...(env ? { env } : {}),
          args,
        },
      };
    }
  } catch {
    // Fall through to locally installed Chrome / Edge channel
  }

  if (process.platform === 'win32') {
    const chromePaths = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    ];
    if (chromePaths.some((p) => fs.existsSync(p))) {
      return { channel: 'chrome', launchOptions: { args } };
    }
    return { channel: 'msedge', launchOptions: { args } };
  }

  return {
    channel: 'chrome',
    launchOptions: {
      ...(env ? { env } : {}),
      args,
    },
  };
}

const chromiumOptions = resolveChromiumOptions();

export default defineConfig({
  testDir: './tests',
  testMatch: /(regression|openPreview)\.spec\.js/,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 2,
  retries: process.env.CI ? 2 : 1,
  reporter: [['list']],

  use: {
    baseURL: FRONTEND_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  projects: [
    {
      name: 'desktop-chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...chromiumOptions,
        viewport: { width: 1440, height: 900 },
        headless: true,
      },
    },
    {
      name: 'tablet-chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...chromiumOptions,
        viewport: { width: 1024, height: 768 },
        hasTouch: true,
        isMobile: false,
        headless: true,
      },
    },
  ],

  webServer: {
    name: 'frontend-preview',
    command: `npx vite preview --host 127.0.0.1 --port ${PREVIEW_PORT} --strictPort`,
    cwd: __dirname,
    url: FRONTEND_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
