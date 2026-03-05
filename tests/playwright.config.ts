// ─────────────────────────────────────────────────────────────
// tests/playwright.config.ts
// Playwright configuration for Molokai RIA OS E2E tests
// ─────────────────────────────────────────────────────────────

import { defineConfig, devices } from '@playwright/test';
import path from 'path';

/**
 * Read environment variables.
 * For CI: set these as GitHub Actions secrets / environment variables.
 * For local dev: create a .env.e2e file in the project root.
 */

// Base URLs — override with env vars in CI
const clientPortalUrl = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const advisorHubUrl = process.env.E2E_ADVISOR_URL ?? 'http://localhost:3001';
const apiUrl = process.env.E2E_API_URL ?? 'http://localhost:4000';

// Auth state storage — reuse across test suites to avoid repeated logins
const clientAuthStoragePath = path.join(__dirname, '.auth', 'client-user.json');
const advisorAuthStoragePath = path.join(__dirname, '.auth', 'advisor-user.json');

export default defineConfig({
  // ── Test Directory ─────────────────────────────────────────
  testDir: './e2e',
  testMatch: ['**/*.spec.ts'],

  // ── Output Directories ─────────────────────────────────────
  outputDir: path.join(__dirname, '..', 'test-results', 'e2e'),

  // ── Execution Settings ─────────────────────────────────────
  // Maximum time one test can run
  timeout: 60_000,

  // Maximum time an expect() assertion can wait
  expect: {
    timeout: 10_000,
  },

  // Run tests in parallel — safe because each test manages its own page
  fullyParallel: true,

  // Fail the build on CI if any test.only() is accidentally left in
  forbidOnly: !!process.env.CI,

  // Retry flaky tests: 2 retries in CI, 0 locally
  retries: process.env.CI ? 2 : 0,

  // Number of parallel workers:
  // - CI: limited to 4 workers to avoid resource contention
  // - Local: half available cores
  workers: process.env.CI ? 4 : '50%',

  // ── Reporters ─────────────────────────────────────────────
  reporter: [
    // Human-readable output in terminal
    ['list'],
    // HTML report saved to playwright-report/
    ['html', { outputFolder: path.join(__dirname, '..', 'playwright-report'), open: 'never' }],
    // JUnit XML for CI artifact upload (GitHub Actions test reporter)
    ['junit', { outputFile: path.join(__dirname, '..', 'test-results', 'e2e', 'junit.xml') }],
    // JSON report for programmatic analysis
    ['json', { outputFile: path.join(__dirname, '..', 'test-results', 'e2e', 'results.json') }],
  ],

  // ── Global Setup / Teardown ───────────────────────────────
  // These run once before/after all test files
  // globalSetup: './e2e/global-setup.ts',
  // globalTeardown: './e2e/global-teardown.ts',

  // ── Shared Test Configuration ─────────────────────────────
  use: {
    // Base URL for page.goto('/path')
    baseURL: clientPortalUrl,

    // Browser context options
    viewport: { width: 1280, height: 720 },

    // Capture artifacts on failure
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'on-first-retry',

    // Navigation timeout (time to wait for page.goto to complete)
    navigationTimeout: 30_000,

    // Action timeout (time to wait for locator actions)
    actionTimeout: 10_000,

    // Ignore HTTPS errors — useful for dev with self-signed certs
    ignoreHTTPSErrors: process.env.NODE_ENV === 'development',

    // Extra HTTP headers for all requests
    extraHTTPHeaders: {
      'X-Test-Suite': 'playwright-e2e',
    },
  },

  // ── Browser Projects ──────────────────────────────────────
  projects: [
    // ── Authentication Setup ──────────────────────────────
    // Run auth setup projects first — save storage state to .auth/ files
    // These projects don't run test specs, just set up auth state.
    {
      name: 'client-auth-setup',
      testMatch: /.*\/auth-setup\/client\.setup\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'advisor-auth-setup',
      testMatch: /.*\/auth-setup\/advisor\.setup\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },

    // ── Client Portal Tests ───────────────────────────────
    {
      name: 'client-portal-chromium',
      dependencies: ['client-auth-setup'],
      testMatch: /.*client-portal\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: clientPortalUrl,
        storageState: clientAuthStoragePath,
        // Inject env vars accessible in test files via process.env
        launchOptions: {
          args: ['--disable-dev-shm-usage'], // Prevents OOM in Docker
        },
      },
    },
    {
      name: 'client-portal-firefox',
      dependencies: ['client-auth-setup'],
      testMatch: /.*client-portal\.spec\.ts/,
      use: {
        ...devices['Desktop Firefox'],
        baseURL: clientPortalUrl,
        storageState: clientAuthStoragePath,
      },
    },
    {
      name: 'client-portal-safari',
      dependencies: ['client-auth-setup'],
      testMatch: /.*client-portal\.spec\.ts/,
      use: {
        ...devices['Desktop Safari'],
        baseURL: clientPortalUrl,
        storageState: clientAuthStoragePath,
      },
    },

    // ── Mobile Viewports ──────────────────────────────────
    {
      name: 'client-portal-mobile-chrome',
      dependencies: ['client-auth-setup'],
      testMatch: /.*client-portal\.spec\.ts/,
      use: {
        ...devices['Pixel 7'],
        baseURL: clientPortalUrl,
        storageState: clientAuthStoragePath,
      },
    },
    {
      name: 'client-portal-mobile-safari',
      dependencies: ['client-auth-setup'],
      testMatch: /.*client-portal\.spec\.ts/,
      use: {
        ...devices['iPhone 14'],
        baseURL: clientPortalUrl,
        storageState: clientAuthStoragePath,
      },
    },

    // ── Advisor Hub Tests ─────────────────────────────────
    {
      name: 'advisor-hub-chromium',
      dependencies: ['advisor-auth-setup'],
      testMatch: /.*advisor-hub\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: advisorHubUrl,
        storageState: advisorAuthStoragePath,
      },
    },

    // ── Accessibility Tests ───────────────────────────────
    {
      name: 'accessibility',
      testMatch: /.*accessibility\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: clientPortalUrl,
        storageState: clientAuthStoragePath,
      },
    },

    // ── API Smoke Tests ───────────────────────────────────
    // These test the API layer directly (no browser UI)
    {
      name: 'api-smoke',
      testMatch: /.*api-smoke\.spec\.ts/,
      use: {
        baseURL: apiUrl,
      },
    },
  ],

  // ── Dev Server Auto-Start ─────────────────────────────────
  // In CI or if running against an already-started server,
  // comment out the webServer blocks.
  // Locally, Playwright can start the servers automatically:
  webServer: process.env.CI
    ? undefined
    : [
        {
          command: 'npm run dev:client-portal',
          url: `${clientPortalUrl}/api/health`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          stdout: 'pipe',
          stderr: 'pipe',
          env: {
            NODE_ENV: 'test',
            NEXT_PUBLIC_API_BASE_URL: apiUrl,
          },
        },
        {
          command: 'npm run dev:api',
          url: `${apiUrl}/health`,
          reuseExistingServer: !process.env.CI,
          timeout: 60_000,
          stdout: 'pipe',
          stderr: 'pipe',
          env: {
            NODE_ENV: 'test',
            PORT: '4000',
          },
        },
      ],
});
