import { expect } from '@playwright/test';
import { isPlaceholder, readEnv } from '../config/env';
import { sidebarItem } from '../config/navigation';
import { absoluteUrl, routePath } from '../config/routes';
import { BasePage } from './base.page';
import { LoginPage } from './login.page';

export class ShellPage extends BasePage {
  async expectAppShell(): Promise<void> {
    await expect(this.loc('shell.sidebar')).toBeVisible();
    await this.expectNoFatalError();
  }

  async openSection(name: string): Promise<void> {
    const item = sidebarItem(name);
    await this.loc(item.nav).click();
  }

  async expectSection(name: string): Promise<void> {
    const item = sidebarItem(name);
    await expect(this.loc(item.page)).toBeVisible();
    await expect(this.page).toHaveURL(new RegExp(`${item.route.replace('/', '\\/')}(?:$|[/?#])`));
    await this.expectNoFatalError();
  }

  /**
   * Moves to TEST_CLIENT_NAME before any read or write that could touch learner data.
   * The client entry is an option or menuitem whose accessible name equals the configured name.
   */
  async useDesignatedTestClient(): Promise<void> {
    const env = readEnv();
    if (isPlaceholder(env.testClientName)) {
      throw new Error('TEST_CLIENT_NAME is a placeholder. Refusing to leave the current client.');
    }
    const switcher = this.loc('shell.clientSwitcher');
    await expect(switcher).toBeVisible();
    const current = (await switcher.innerText()).split('\n').map((line) => line.trim());
    if (current.includes(env.testClientName)) return;
    await switcher.click();
    const choice = this.page
      .getByRole('option', { name: env.testClientName, exact: true })
      .or(this.page.getByRole('menuitem', { name: env.testClientName, exact: true }));
    await expect(choice).toBeVisible();
    await choice.click();
    await expect(switcher).toContainText(env.testClientName);
  }

  async logout(): Promise<void> {
    await this.loc('shell.accountMenu').click();
    await this.loc('shell.logout').click();
    await new LoginPage(this.page).expectForm();
  }

  async openProtectedHome(): Promise<void> {
    await this.page.goto(absoluteUrl(routePath('dashboard')), { waitUntil: 'domcontentloaded' });
  }
}
