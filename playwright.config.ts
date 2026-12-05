import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';
import { readEnv } from './config/env';

const env = readEnv();

const testDir = defineBddConfig({
  features: 'features/**/*.feature',
  steps: ['steps/**/*.ts', 'fixtures/test.ts'],
  featuresRoot: '.',
});

export default defineConfig({
  testDir,
  globalSetup: './global-setup.ts',
  globalTeardown: './global-teardown.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 1,
  workers: 2,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'reports/playwright-html' }],
    ['json', { outputFile: 'reports/playwright-report.json' }],
    ['allure-playwright', { resultsDir: 'allure-results', detail: true, suiteTitle: true }],
    ['./reporters/health-reporter.ts'],
  ],
  use: {
    baseURL: env.baseUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    locale: 'en-US',
  },
  projects: [
    { name: 'smoke', grep: /@smoke/ },
    { name: 'sanity', grep: /@sanity/ },
  ],
});
