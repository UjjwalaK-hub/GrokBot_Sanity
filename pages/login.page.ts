import { expect } from '@playwright/test';
import { absoluteUrl, routePath } from '../config/routes';
import { selector } from '../config/selectors';
import { BasePage } from './base.page';

export class LoginPage extends BasePage {
  async open(): Promise<void> {
    await this.page.goto(absoluteUrl(routePath('login')), { waitUntil: 'domcontentloaded' });
    await this.expectForm();
  }

  async expectForm(): Promise<void> {
    await expect(this.loc('login.form')).toBeVisible();
  }

  async formIsVisible(): Promise<boolean> {
    const form = this.loc('login.form');
    const shell = this.page.locator(selector('shell.sidebar'));
    const chooser = this.page.locator(selector('chooser.root'));
    await expect(form.or(shell).or(chooser)).toBeVisible();
    return form.isVisible();
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.loc('login.email').fill(email);
    await this.loc('login.password').fill(password);
    await this.loc('login.submit').click();
  }

  async expectError(): Promise<void> {
    await expect(this.loc('login.error')).toBeVisible();
    await this.expectForm();
  }
}
