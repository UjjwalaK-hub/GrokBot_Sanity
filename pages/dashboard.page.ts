import { expect } from '@playwright/test';
import { BasePage } from './base.page';

export class DashboardPage extends BasePage {
  async expectAdminHome(): Promise<void> {
    await expect(this.loc('dashboard.adminHome')).toBeVisible();
    await this.expectNoFatalError();
  }

  async expectFacilitatorHome(): Promise<void> {
    await expect(this.loc('dashboard.facilitatorHome')).toBeVisible();
    await this.expectNoFatalError();
  }

  async expectCardsShowData(): Promise<void> {
    await expect(this.loc('dashboard.card').first()).toBeVisible();
    const value = this.loc('dashboard.cardValue').first();
    await expect(value).toBeVisible();
    await expect(value).not.toHaveText(/^\s*$/);
    await expect(value).not.toHaveText(/error|undefined|NaN/i);
  }
}
