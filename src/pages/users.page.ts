import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';

/**
 * Admin user management. Read-only in this suite: search and open the first row.
 * PLACEHOLDER: search label and whether rows are table rows.
 * Do not edit, invite, or email a user from here.
 */
export class UsersPage {
  constructor(
    private readonly page: Page,
    private readonly env: EnvConfig,
  ) {}

  async search(query: string): Promise<void> {
    const box = this.page.getByRole('searchbox', { name: /user/i }).or(this.page.getByRole('textbox', { name: /search users/i }));
    await box.first().fill(query, { timeout: this.env.timeouts_ms.action });
  }

  async openFirst(): Promise<void> {
    const row = this.page.getByRole('row').nth(1).or(this.page.getByRole('link').first());
    await row.first().click({ timeout: this.env.timeouts_ms.action });
  }
}
