import { expect, type Locator, type Page } from '@playwright/test';
import { selector } from '../config/selectors';

/**
 * Shared page. Locators are the guessed catalog in config/selectors.ts.
 * TODO: confirm every data-testid against the live shell.
 */
export class BasePage {
  constructor(protected readonly page: Page) {}

  loc(id: string): Locator {
    return this.page.locator(selector(id));
  }

  async expectNoFatalError(): Promise<void> {
    await expect(this.loc('shell.fatal')).toHaveCount(0);
  }
}
