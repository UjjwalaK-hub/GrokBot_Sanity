import { expect } from '@playwright/test';
import { absoluteUrl, routePath } from '../config/routes';
import { assertAutomationLabel, assertWritesAllowed } from '../utils/safety';
import { archiveByName } from './archive';
import { BasePage } from './base.page';
import { ShellPage } from './shell.page';

export class NotificationsPage extends BasePage {
  /** Always throws. The suite must not grow a step that sends a plan. */
  send(): never {
    throw new Error('Refusing to send a notification. This suite never sends real notifications.');
  }

  async createDraft(name: string): Promise<void> {
    assertWritesAllowed('create notification plan');
    assertAutomationLabel(name);
    await new ShellPage(this.page).useDesignatedTestClient();
    await this.page.goto(absoluteUrl(routePath('notifications')), { waitUntil: 'domcontentloaded' });
    await this.loc('notification.create').click();
    await this.loc('notification.name').fill(name);
    await this.saveDraft();
  }

  async addItem(planName: string): Promise<void> {
    assertWritesAllowed('add notification item');
    assertAutomationLabel(planName);
    await this.loc('notification.addItem').click();
    await this.loc('notification.itemTitle').fill(`${planName} item`);
    await this.loc('notification.itemSave').click();
    await this.expectDraft();
  }

  async expectDraft(): Promise<void> {
    await expect(this.loc('notification.status')).toHaveText(/draft/i);
  }

  async openLogs(): Promise<void> {
    await this.loc('notification.logs').click();
    await expect(this.loc('notification.logPanel')).toBeVisible();
    await this.expectNoFatalError();
  }

  async deleteDraft(name: string): Promise<void> {
    await archiveByName(this.page, {
      route: routePath('notifications'),
      search: 'notification.search',
      name,
      row: 'notification.row',
      empty: 'notification.empty',
      action: 'notification.deleteDraft',
    });
  }

  private async saveDraft(): Promise<void> {
    await this.loc('notification.saveDraft').click();
    await this.expectDraft();
  }
}
