import { expect } from '@playwright/test';
import { DashboardPage } from '../pages/dashboard.page';
import { ShellPage } from '../pages/shell.page';
import { readGuard } from '../utils/network-guard';
import { Then, When } from './bdd';

Then('the dashboard is loaded', async ({ page, bag }) => {
  const dashboard = new DashboardPage(page);
  if (bag.role === 'Facilitator') await dashboard.expectFacilitatorHome();
  else await dashboard.expectAdminHome();
});

Then('dashboard cards show data', async ({ page }) => {
  await new DashboardPage(page).expectCardsShowData();
});

When('I open the {string} section', async ({ page }, name: string) => {
  await new ShellPage(page).openSection(name);
});

Then('the {string} section loads without an error', async ({ page }, name: string) => {
  await new ShellPage(page).expectSection(name);
  const serverErrors = readGuard(page).serverErrors;
  expect(serverErrors, serverErrors.join('\n')).toEqual([]);
});
