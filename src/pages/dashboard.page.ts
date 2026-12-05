import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';

/**
 * Dashboard.
 * PLACEHOLDER: heading "Dashboard" and the card container are not confirmed.
 * Prefer a test id `dashboard-cards` when the app has one; the region fallback is the assumption.
 */
export class DashboardPage {
  constructor(
    private readonly page: Page,
    private readonly env: EnvConfig,
  ) {}

  heading() {
    return this.page.getByRole('heading', { name: 'Dashboard', exact: true });
  }

  cards() {
    return this.page.getByTestId('dashboard-cards').or(this.page.getByRole('region', { name: /dashboard/i }));
  }

  async waitForCards(): Promise<void> {
    await this.cards().first().waitFor({ state: 'visible', timeout: this.env.timeouts_ms.assertion });
  }
}
