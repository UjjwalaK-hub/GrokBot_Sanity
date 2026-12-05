import { expect } from '@playwright/test';
import { isPlaceholder, readEnv } from '../config/env';
import { authenticate, parseRole } from '../fixtures/session';
import { ShellPage } from '../pages/shell.page';
import { SimulationPage } from '../pages/simulation.page';
import { buildLabel } from '../utils/safety';
import { Then, When } from './bdd';

function skipIfSimUnconfigured($testInfo: { annotations: { type: string; description?: string }[]; skip: (condition: boolean, description?: string) => void }): void {
  const env = readEnv();
  if (isPlaceholder(env.testClientName)) {
    $testInfo.annotations.push({ type: 'TEST_CLIENT', description: 'TEST_CLIENT_NAME is not set' });
    $testInfo.skip(true, 'TEST_CLIENT_NAME is not set. Refusing to open a simulation outside the designated test client.');
  }
  if (isPlaceholder(env.simActivityName)) {
    $testInfo.annotations.push({ type: 'SIM_ACTIVITY', description: 'SIM_ACTIVITY_NAME is not set' });
    $testInfo.skip(true, 'SIM_ACTIVITY_NAME is not set. Refusing to guess a learner simulation.');
  }
}

When('I open the configured simulation in Studio', async ({ page, $testInfo }) => {
  skipIfSimUnconfigured($testInfo);
  await new SimulationPage(page).open(readEnv().simActivityName);
});

When('I set the studio simulation note to a unique value', async ({ page, bag, cleanupBin, $testInfo }) => {
  const note = buildLabel('note', Date.now(), $testInfo.parallelIndex);
  bag.note = note;
  cleanupBin.track('simulation', note);
  await new SimulationPage(page).setNote(note);
});

When('I refresh the page', async ({ page }) => {
  await page.reload({ waitUntil: 'domcontentloaded' });
});

Then('the studio simulation note is still the unique value', async ({ page, bag }) => {
  if (!bag.note) throw new Error('The scenario did not record a simulation note.');
  await new SimulationPage(page).expectNote(bag.note);
});

When('I log out and sign back in as {string}', async ({ page, browser, bag }, roleName: string) => {
  const role = parseRole(roleName);
  bag.role = role;
  await new ShellPage(page).logout();
  await authenticate(page, browser, role);
  await new SimulationPage(page).open(readEnv().simActivityName);
});

When('I push the current screen to the participant', async ({ page }) => {
  await new SimulationPage(page).pushScreen();
});

Then('the screen push is acknowledged', async ({ page }) => {
  await new SimulationPage(page).expectPushAcknowledged();
});

When('I export the simulation data', async ({ page, bag }) => {
  bag.download = await new SimulationPage(page).exportData();
});

Then('a simulation export file downloads', async ({ bag }) => {
  expect(bag.download, 'export did not capture a download').toBeTruthy();
  expect(bag.download?.suggestedFilename() ?? '').toMatch(/\.(csv|json|xlsx)$/i);
});

Then('the studio dashboard shows a simulation value', async ({ page }) => {
  await new SimulationPage(page).expectDashboardValue();
});
