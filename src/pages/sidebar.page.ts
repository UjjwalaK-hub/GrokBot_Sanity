import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';

/**
 * Main sidebar.
 * PLACEHOLDER: landmark name and the exact labels (Journeys, Cohorts, Users, Communication,
 * Media Manager, Notifications, Reports, Settings, User management).
 */
export class SidebarPage {
  constructor(
    private readonly page: Page,
    private readonly env: EnvConfig,
  ) {}

  private nav() {
    return this.page.getByRole('navigation', { name: /sidebar|main/i }).or(this.page.getByRole('navigation'));
  }

  item(name: string) {
    return this.nav().getByRole('link', { name, exact: true }).or(this.nav().getByRole('button', { name, exact: true }));
  }

  async open(name: string): Promise<void> {
    await this.item(name).first().click({ timeout: this.env.timeouts_ms.action });
  }
}
