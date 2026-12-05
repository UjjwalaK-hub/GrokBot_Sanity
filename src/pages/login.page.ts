import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';

/**
 * BTS Studio Admin login page.
 * Known on https://admintest.bts-studio.com/ : "Sign in with Microsoft", "Email address",
 * "Password", and "Sign in". Heading and post-login route are still TODO(user).
 */
export class LoginPage {
  constructor(
    private readonly page: Page,
    private readonly env: EnvConfig,
  ) {}

  async open(): Promise<void> {
    const target = this.env.login_url || new URL('login', this.env.base_url).toString();
    await this.page.goto(target, { waitUntil: 'domcontentloaded' });
  }

  card(name: string) {
    return this.page.getByRole('heading', { name, exact: true }).or(this.page.getByText(name, { exact: true }));
  }

  heading() {
    return this.page.getByRole('heading', { name: this.env.auth.login_page.heading_text, exact: true });
  }

  microsoftButton() {
    return this.page.getByRole('button', { name: this.env.auth.sso_button_text, exact: true });
  }

  /** TODO(user): confirm the accessible name. The known page shows "Email address" and placeholder you@bts.com. */
  emailField() {
    const byRole = this.page.getByRole('textbox', { name: /email address/i });
    const byPlaceholder = this.page.getByPlaceholder(this.env.auth.login_page.email_placeholder);
    return byRole.or(byPlaceholder);
  }

  passwordField() {
    return this.page.getByRole('textbox', { name: /^password$/i }).or(this.page.getByLabel(/^password$/i));
  }

  signInButton() {
    return this.page.getByRole('button', { name: this.env.auth.login_page.sign_in_button_text, exact: true });
  }

  async signInWithEmail(username: string, password: string): Promise<void> {
    await this.emailField().fill(username);
    await this.passwordField().fill(password);
    await this.signInButton().click();
  }
}
