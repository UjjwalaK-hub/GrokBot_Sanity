import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';

/**
 * Studio side of an integrated sim. Do not open the sim player or score it.
 * PLACEHOLDER: integration entry, screen-push, export, and dashboard values.
 */
export class StudioSimPage {
  constructor(
    private readonly page: Page,
    private readonly env: EnvConfig,
  ) {}

  async open(name: string): Promise<void> {
    await this.page.getByRole('link', { name }).or(this.page.getByRole('button', { name })).first().click({
      timeout: this.env.timeouts_ms.action,
    });
  }

  async pushScreen(): Promise<void> {
    await this.page.getByRole('button', { name: /push screen|push to participant/i }).click({ timeout: this.env.timeouts_ms.action });
  }

  async exportData(): Promise<void> {
    await this.page.getByRole('button', { name: /export/i }).click({ timeout: this.env.timeouts_ms.action });
  }

  dashboardValues() {
    return this.page.getByTestId('sim-dashboard-values').or(this.page.getByRole('region', { name: /sim dashboard/i }));
  }
}
