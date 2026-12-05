import type { Page } from '@playwright/test';

/**
 * Microsoft SSO pages. Selectors for loginfmt / passwd come from QA-LOGIN.
 * "Yes" on "Stay signed in?" is the only Yes this runner clicks.
 */
export class MicrosoftLoginPage {
  constructor(private readonly page: Page) {}

  async bodyText(): Promise<string> {
    return this.page.locator('body').innerText().catch(() => '');
  }

  async chooseAccount(username: string): Promise<void> {
    const tile = this.page.getByRole('button', { name: new RegExp(escapeRegExp(username), 'i') });
    if (await tile.count()) {
      await tile.first().click();
      return;
    }
    await this.page.getByRole('button', { name: /use another account/i }).click();
  }

  async submitEmail(username: string): Promise<void> {
    const email = this.page.locator('input[name="loginfmt"], input[type="email"]').first();
    await email.fill(username);
    await this.page.getByRole('button', { name: /^next$/i }).click();
  }

  async submitPassword(password: string): Promise<void> {
    const field = this.page.locator('input[name="passwd"], input[type="password"]').first();
    await field.fill(password);
    await this.page.getByRole('button', { name: /^sign in$/i }).click();
  }

  async submitTotp(code: string): Promise<void> {
    const field = this.page.locator('input[name="otc"], input[name="idTxtBx_SAOTCC_OTC"]').first();
    await field.fill(code);
    const verify = this.page.getByRole('button', { name: /^(verify|next|sign in)$/i });
    await verify.first().click();
  }

  async staySignedIn(): Promise<void> {
    await this.page.getByRole('button', { name: /^yes$/i }).click();
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
