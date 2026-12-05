import { expect } from '@playwright/test';
import { BasePage } from './base.page';

export class AppChooserPage extends BasePage {
  async expectVisible(): Promise<void> {
    await expect(this.loc('chooser.root')).toBeVisible();
  }

  async expectLists(name: string): Promise<void> {
    await expect(this.loc('chooser.card').filter({ hasText: name })).toBeVisible();
  }

  async openApp(name: string): Promise<void> {
    await this.loc('chooser.card').filter({ hasText: name }).click();
  }
}
