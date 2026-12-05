import { expect } from '@playwright/test';
import { assertAutomationLabel, assertWritesAllowed } from '../utils/safety';
import { BasePage } from './base.page';

export class PublishPage extends BasePage {
  async publish(journeyName: string): Promise<void> {
    assertWritesAllowed('publish journey');
    assertAutomationLabel(journeyName);
    await this.loc('publish.button').click();
    await this.loc('publish.confirm').click();
    await expect(this.loc('publish.version').first()).toBeVisible();
  }

  async expectDiff(journeyName: string): Promise<void> {
    const diff = this.loc('publish.diff');
    if (!(await diff.isVisible())) {
      await this.loc('publish.diffTab').click();
    }
    await expect(diff).toBeVisible();
    await expect(diff).toContainText(journeyName);
  }

  async expectHistory(): Promise<void> {
    await expect(this.loc('publish.history')).toBeVisible();
    await expect(this.loc('publish.version').first()).toBeVisible();
  }
}
