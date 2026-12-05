import { expect } from '@playwright/test';
import { isPlaceholder, readEnv } from '../config/env';
import { absoluteUrl, routePath } from '../config/routes';
import { AUTOMATION_PREFIX } from '../utils/safety';
import { BasePage } from './base.page';

export class MediaManagerPage extends BasePage {
  async open(): Promise<void> {
    await this.page.goto(absoluteUrl(routePath('media')), { waitUntil: 'domcontentloaded' });
    await expect(this.loc('page.media')).toBeVisible();
  }

  async search(): Promise<void> {
    const configured = readEnv().mediaSearchTerm;
    const term = isPlaceholder(configured) ? AUTOMATION_PREFIX : configured;
    await this.loc('media.search').fill(term);
    await expect(this.loc('media.status')).toBeVisible();
    await expect(this.loc('media.status')).toContainText(/\d/);
    await expect(this.loc('media.results')).toBeVisible();
    await this.expectNoFatalError();
  }
}
