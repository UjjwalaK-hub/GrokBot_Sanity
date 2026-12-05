import { spawnSync } from 'node:child_process';
import { defineConfig, devices } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';
import { featuresForPlaywright, type FeatureRef } from './src/config/feature-list';
import { loadEnv } from './src/config/load-env';
import { repoRoot } from './src/config/paths';
import type { CaptureMode } from './src/config/types';

const root = repoRoot();
const features = featuresForPlaywright(root);
const envId = (process.env.ENV || process.env.QA_ENV || 'preprod').toLowerCase();

let video: CaptureMode = 'retain-on-failure';
let trace: CaptureMode = 'retain-on-failure';
try {
  if (envId === 'preprod' || envId === 'prod') {
    const env = loadEnv(root, envId);
    video = env.evidence.video;
    trace = env.evidence.trace;
  }
} catch {
  // Keep failure capture when the ENV file cannot be read at config load.
}

const steps = ['src/fixtures.ts', 'src/steps/**/*.ts'];
const browser = {
  ...devices['Desktop Chrome'],
  viewport: { width: 1440, height: 900 },
  video,
  trace,
  screenshot: 'only-on-failure' as const,
};

function projectFor(name: string, files: FeatureRef[], dependencies: string[]) {
  if (files.length === 0) return null;
  const testDir = defineBddConfig({
    features: files.map((feature) => feature.file),
    steps,
    outputDir: `.features-gen/${name}`,
  });
  return {
    name,
    testDir,
    dependencies,
    use: browser,
  };
}

const smoke = features.filter((feature) => feature.id.startsWith('SMK-'));
const sanity = features.filter((feature) => feature.id.startsWith('SAN-'));
const projects = [
  projectFor('smoke', smoke, []),
  projectFor('sanity', sanity, smoke.length > 0 ? ['smoke'] : []),
].filter((project) => project !== null);

// bddgen loads this file with PLAYWRIGHT_BDD_GEN=1. A normal `playwright test`
// generates the specs first so `npx playwright test --list` shows the tags.
if (!process.env.PLAYWRIGHT_BDD_GEN && !process.env.TEST_WORKER_INDEX) {
  const generated = spawnSync(process.execPath, ['node_modules/playwright-bdd/dist/cli/index.js'], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
  if (generated.status !== 0) {
    throw new Error('bddgen failed while preparing the Playwright projects');
  }
}

export default defineConfig({
  fullyParallel: false,
  workers: 1,
  retries: 1,
  timeout: 120_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['allure-playwright', { resultsDir: 'allure-results' }],
    ['./src/reporter/qa-reporter.ts'],
  ],
  globalSetup: './src/runtime/global-setup.ts',
  globalTeardown: './src/runtime/global-teardown.ts',
  outputDir: 'test-results',
  use: {
    viewport: { width: 1440, height: 900 },
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: projects.length > 0 ? projects : [{ name: 'no-suites', testDir: './src/steps', testMatch: /does-not-match-anything/ }],
});
