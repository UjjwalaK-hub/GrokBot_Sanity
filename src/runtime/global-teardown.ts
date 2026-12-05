import { chromium } from '@playwright/test';
import { loadEnv } from '../config/load-env';
import { recordsPath, repoRoot } from '../config/paths';
import { leftovers, readCleanupRegistry, registerDeleted, writeCleanupRegistry } from '../cleanup/registry';
import { writesDisabled } from './flags';
import { readStoredPlan } from '../plan/store';
import { performLogin } from '../auth/login-flow';
import { AppShellPage } from '../pages/app-shell.page';
import { CohortsPage } from '../pages/cohorts.page';
import { JourneysPage } from '../pages/journeys.page';

/**
 * Archive/delete AUTO_SMOKE_ records left after a failed run.
 * A missing control is reported and does not throw: the registry still lists the leftover.
 */
export default async function globalTeardown(): Promise<void> {
  if (writesDisabled()) return;
  const root = repoRoot();
  const plan = readStoredPlan(root);
  if (!plan || plan.dry_run) return;
  const file = recordsPath(root, plan.run_id);
  const registry = readCleanupRegistry(file);
  if (!registry) return;
  const pending = leftovers(registry);
  if (pending.length === 0) return;
  const env = loadEnv(root, plan.env_id === 'prod' ? 'prod' : 'preprod');
  const browser = await chromium.launch({ headless: true }).catch(() => null);
  if (!browser) {
    console.error(`Cleanup could not start a browser. Leftovers: ${pending.map((item) => item.name).join(', ')}`);
    return;
  }
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await performLogin(page, env, { role: 'admin' });
    const shell = new AppShellPage(page, env);
    const journeys = new JourneysPage(shell, env);
    const cohorts = new CohortsPage(shell, env);
    let next = registry;
    for (const record of pending) {
      try {
        if (record.kind === 'cohort') await cohorts.deleteIfExists(record.name);
        else await journeys.deleteIfExists(record.name);
        next = registerDeleted(next, record.name);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'cleanup failed';
        console.error(`Cleanup left ${record.kind} ${record.name}: ${message}`);
      }
    }
    writeCleanupRegistry(file, next);
  } finally {
    await browser.close();
  }
}
