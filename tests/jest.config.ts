// ─────────────────────────────────────────────────────────────
// tests/jest.config.ts
// Jest configuration for unit and integration tests
// ─────────────────────────────────────────────────────────────

import type { Config } from 'jest';
import path from 'path';

const rootDir = path.resolve(__dirname, '..');

const config: Config = {
  // ── Root ────────────────────────────────────────────────────
  rootDir,
  displayName: 'molokai-ria-os',

  // ── TypeScript Transform ──────────────────────────────────
  preset: 'ts-jest',
  testEnvironment: 'node',

  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: {
          // Inline tsconfig overrides for tests
          target: 'ES2020',
          module: 'commonjs',
          moduleResolution: 'node',
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
          strict: true,
          skipLibCheck: true,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
        },
        diagnostics: {
          // Don't fail tests on TS type errors in test files
          // (only fail on runtime errors)
          warnOnly: true,
          ignoreCodes: ['TS2345', 'TS2307', 'TS2339', 'TS7016'],
        },
      },
    ],
  },

  // ── Module Resolution ─────────────────────────────────────
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  moduleDirectories: ['node_modules', '<rootDir>/src'],

  moduleNameMapper: {
    // Handle path aliases if defined in tsconfig
    '^@/(.*)$': '<rootDir>/src/$1',
    '^~/(.*)$': '<rootDir>/$1',
  },

  // ── Test Discovery ────────────────────────────────────────
  // Default run: unit + integration (not e2e — those run with Playwright)
  testMatch: [
    '<rootDir>/tests/unit/**/*.test.ts',
    '<rootDir>/tests/integration/**/*.test.ts',
  ],

  // Exclude e2e tests (run via Playwright separately)
  testPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/tests/e2e/',
    '<rootDir>/dist/',
    '<rootDir>/.next/',
  ],

  // ── Coverage ──────────────────────────────────────────────
  collectCoverage: false, // Enable via --coverage flag or test:coverage npm script
  collectCoverageFrom: [
    '<rootDir>/src/**/*.ts',
    '!<rootDir>/src/**/*.d.ts',
    '!<rootDir>/src/types/**',
    '!<rootDir>/src/api/server.ts',   // Server bootstrap — tested via integration
    '!<rootDir>/src/config/index.ts', // Config loader — environment-dependent
  ],
  coverageDirectory: '<rootDir>/coverage',
  coverageReporters: ['text', 'lcov', 'html', 'json-summary'],
  coverageThresholds: {
    global: {
      branches: 70,
      functions: 75,
      lines: 75,
      statements: 75,
    },
    // Critical path files — higher thresholds
    '<rootDir>/src/lib/pii-sanitizer.ts': {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    '<rootDir>/src/lib/compliance-logger.ts': {
      branches: 80,
      functions: 85,
      lines: 85,
      statements: 85,
    },
    '<rootDir>/src/lib/usage-tracker.ts': {
      branches: 80,
      functions: 85,
      lines: 85,
      statements: 85,
    },
  },

  // ── Test Suite Configuration ──────────────────────────────
  // Setup files run before the test framework is installed
  // setupFiles: ['<rootDir>/tests/setup/env.ts'],

  // Setup files run after the test framework is installed (jest globals available)
  // Global setup/teardown (if needed for shared test infrastructure)
  // globalSetup: '<rootDir>/tests/setup/global-setup.ts',
  // globalTeardown: '<rootDir>/tests/setup/global-teardown.ts',

  // ── Performance ───────────────────────────────────────────
  maxWorkers: '50%', // Use half available CPUs — prevents OOM during CI

  // ── Timeouts ──────────────────────────────────────────────
  testTimeout: 30_000, // 30 seconds — accounts for Cosmos mock latency
  // Integration tests may take longer
  // Override per-suite with jest.setTimeout() in the test file

  // ── Reporters ─────────────────────────────────────────────
  reporters: [
    'default',
    // JSON reporter for CI artifact upload
    [
      'jest-junit',
      {
        outputDirectory: '<rootDir>/test-results',
        outputName: 'junit.xml',
        classNameTemplate: '{classname}',
        titleTemplate: '{title}',
        ancestorSeparator: ' › ',
        usePathForSuiteName: true,
      },
    ],
  ],

  // ── Verbose ───────────────────────────────────────────────
  verbose: true,

  // ── Globals ───────────────────────────────────────────────
  globals: {
    // These are available in all test files without import
    __DEV__: true,
    __TEST__: true,
  },

  // ── Mock Configuration ────────────────────────────────────
  clearMocks: true,      // Clear mock.calls, mock.instances between tests
  resetMocks: false,     // Don't reset mock implementations — preserve jest.mock() setup
  restoreMocks: false,   // Don't restore original implementation (use jest.spyOn pattern)

  // ── Watch Mode ────────────────────────────────────────────
  watchPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/dist/',
    '<rootDir>/.next/',
    '<rootDir>/coverage/',
  ],

  // ── Projects (separate configs for unit vs integration) ───
  // Uncomment to run unit and integration with separate configs:
  //
  // projects: [
  //   {
  //     displayName: 'unit',
  //     testMatch: ['<rootDir>/tests/unit/**/*.test.ts'],
  //     testEnvironment: 'node',
  //   },
  //   {
  //     displayName: 'integration',
  //     testMatch: ['<rootDir>/tests/integration/**/*.test.ts'],
  //     testEnvironment: 'node',
  //     testTimeout: 60_000,
  //   },
  // ],
};

export default config;
