import { expect, type Page } from '@playwright/test';
import { absoluteUrl } from '../config/routes';
import { selector } from '../config/selectors';
import { assertAutomationLabel } from '../utils/safety';

/**
 * Selects a labelled row and confirms archive/delete.
 * A missing row is success: the entity never landed, or a previous cleanup removed it.
 */
export async function archiveByName(
  page: Page,
  options: {
    route: string;
    search: string;
    name: string;
    row: string;
    empty: string;
    action: string;
  },
): Promise<void> {
  assertAutomationLabel(options.name);
  await page.goto(absoluteUrl(options.route), { waitUntil: 'domcontentloaded' });
  const search = page.locator(selector(options.search));
  await search.fill(options.name);
  const row = page.locator(selector(options.row)).filter({ hasText: options.name });
  const empty = page.locator(selector(options.empty));
  await expect(row.first().or(empty)).toBeVisible();
  if ((await row.count()) === 0) return;
  await row.first().click();
  await page.locator(selector(options.action)).click();
  await page.locator(selector('archive.confirm')).click();
  await expect(row).toHaveCount(0);
}
