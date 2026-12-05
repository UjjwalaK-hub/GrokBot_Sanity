import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';

/**
 * Notification plans. This suite never clicks Send, Invite, or Notify.
 * PLACEHOLDER: plan and item fields, and the logs tab.
 */
export class NotificationsPage {
  constructor(
    private readonly page: Page,
    private readonly env: EnvConfig,
  ) {}

  async createPlan(name: string): Promise<void> {
    await this.page.getByRole('button', { name: /create plan|new plan/i }).click({ timeout: this.env.timeouts_ms.action });
    await this.page.getByLabel(/plan name|name/i).first().fill(name);
  }

  async addItem(name: string): Promise<void> {
    await this.page.getByRole('button', { name: /add item|new item/i }).click({ timeout: this.env.timeouts_ms.action });
    await this.page.getByLabel(/item name|title/i).first().fill(name);
    await this.page.getByRole('button', { name: /^save$/i }).first().click({ timeout: this.env.timeouts_ms.action });
  }

  async leaveUnsent(): Promise<void> {
    const send = this.page.getByRole('button', { name: /send|notify learners/i });
    if (await send.count()) {
      throw new Error('A send control is visible. This suite must not send notifications.');
    }
  }

  async openLogs(): Promise<void> {
    await this.page.getByRole('tab', { name: /logs/i }).or(this.page.getByRole('link', { name: /logs/i })).first().click({
      timeout: this.env.timeouts_ms.action,
    });
  }
}
