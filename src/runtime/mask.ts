import type { Page } from '@playwright/test';

/** Clear password inputs before a screenshot so the value is not captured. */
export async function maskPasswordFields(page: Page): Promise<void> {
  await page
    .locator('input[type="password"]')
    .evaluateAll((elements) => {
      for (const element of elements) {
        if ('value' in element) element.value = '';
      }
    })
    .catch(() => undefined);
}
