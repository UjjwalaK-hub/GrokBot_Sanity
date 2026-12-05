import { expect } from '@playwright/test';
import { absoluteUrl, routePath } from '../config/routes';
import { BasePage } from './base.page';

export class UserManagementPage extends BasePage {
  async openDirect(): Promise<void> {
    await this.page.goto(absoluteUrl(routePath('users')), { waitUntil: 'domcontentloaded' });
  }

  async search(term: string): Promise<void> {
    await this.loc('users.search').fill(term);
    await expect(this.loc('users.row').filter({ hasText: term }).first()).toBeVisible();
  }

  async openFirst(term: string): Promise<void> {
    await this.loc('users.row').filter({ hasText: term }).first().click();
  }

  async expectProfile(term: string): Promise<void> {
    await expect(this.loc('users.profile')).toBeVisible();
    await expect(this.loc('users.profile')).toContainText(term);
  }

  async expectAccessDenied(): Promise<void> {
    await expect(this.loc('page.accessDenied')).toBeVisible();
    await expect(this.loc('users.row')).toHaveCount(0);
  }
}
