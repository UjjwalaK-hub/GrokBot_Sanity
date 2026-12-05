import { defineConfig, devices } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';
import { featuresForPlaywright } from './src/config/feature-list';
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
  // Keep the defaults when the ENV file cannot be read at config load.
}

const browserUse = {
  ...devices['Desktop Chrome'],
  viewport: { width: 1440, height: 900 },
  video,
  trace,
  screenshot: 'only-on-failure' as const,
};

const featureProjects = features.map((feature) => ({
  name: feature.id,
  testDir: defineBddConfig({
    features: feature.file,
    steps: ['src/fixtures.ts', 'src/steps/**/*.ts'],
    outputDir: `.features-gen/${feature.id}`,
  }),
  dependencies: ['setup-auth'],
  use: browserUse,
}));

const projects = [
  {
    name: 'setup-auth',
    testDir: './src/auth',
    testMatch: /auth\.setup\.ts/,
    use: browserUse,
  },
  ...featureProjects,
];

export default defineConfig({
  fullyParallel: false,
  workers: 1,
  retries: 1,
  timeout: 90_000,
  globalTeardown: './src/runtime/global-teardown.ts',
  forbidOnly: Boolean(process.env.CI),
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['./src/reporter/qa-reporter.ts'],
  ],
  globalSetup: './src/runtime/global-setup.ts',
  outputDir: 'test-results',
  use: {
    viewport: { width: 1440, height: 900 },
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
    trace,
    video,
    screenshot: 'only-on-failure',
  },
  projects:
    projects.length > 0
      ? projects
      : [{ name: 'no-suites', testDir: './src/steps', testMatch: /does-not-match-anything/ }],
});
