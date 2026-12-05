import type { Locator, Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';

/**
 * Shell shared by the unknown post-login UI.
 * TODO(user): replace nav, search, user-menu, and banner locators once the real app is confirmed.
 * Role and accessible-name locators are intentional so the TODOs stay easy to retarget.
 */
export class AppShellPage {
  constructor(
    readonly page: Page,
    private readonly env: EnvConfig,
  ) {}

  async gotoBase(): Promise<void> {
    await this.page.goto(this.env.base_url, { waitUntil: 'domcontentloaded' });
  }

  heading(text: string): Locator {
    return this.page.getByRole('heading', { name: text, exact: true });
  }

  button(name: string): Locator {
    return this.page.getByRole('button', { name, exact: true });
  }

  async clickNamed(name: string): Promise<void> {
    const target = this.button(name)
      .or(this.page.getByRole('link', { name, exact: true }))
      .or(this.page.getByRole('menuitem', { name, exact: true }));
    await target.first().click({ timeout: this.env.timeouts_ms.action });
  }

  async fillLabeled(label: string, value: string): Promise<void> {
    const field = this.page.getByLabel(label, { exact: true }).or(this.page.getByRole('textbox', { name: label, exact: true }));
    await field.first().fill(value, { timeout: this.env.timeouts_ms.action });
  }

  async selectLabeled(label: string, option: string): Promise<void> {
    // TODO(user): Journey/Cohort may be a combobox, a listbox, or a typeahead.
    const combo = this.page.getByRole('combobox', { name: label, exact: true });
    await combo.click({ timeout: this.env.timeouts_ms.action });
    await this.page.getByRole('option', { name: option, exact: true }).click({ timeout: this.env.timeouts_ms.action });
  }

  async openFromNav(pageName: string): Promise<void> {
    // TODO(user): confirm the main navigation landmark and item role.
    const nav = this.page.getByRole('navigation');
    await nav.getByRole('link', { name: pageName, exact: true }).click({ timeout: this.env.timeouts_ms.action });
  }

  async openUserMenu(): Promise<void> {
    // TODO(user): confirm the account control (avatar, name, or "Account").
    const menu = this.page.getByRole('button', { name: /account|profile|user menu|^user$/i });
    await menu.first().click({ timeout: this.env.timeouts_ms.action });
  }

  async search(text: string): Promise<void> {
    // TODO(user): confirm a global or list searchbox. Drop the search scenario if the app has none.
    const box = this.page.getByRole('searchbox').or(this.page.getByRole('textbox', { name: /search/i }));
    await box.first().fill(text, { timeout: this.env.timeouts_ms.action });
  }

  async openTab(name: string): Promise<void> {
    await this.page.getByRole('tab', { name, exact: true }).click({ timeout: this.env.timeouts_ms.action });
  }

  recordRow(name: string): Locator {
    // TODO(user): confirm whether lists are tables, cards, or links.
    return this.page.getByRole('row', { name }).or(this.page.getByRole('link', { name, exact: true }));
  }

  successMessage(): Locator {
    // TODO(user): confirm the success toast text and role.
    return this.page.getByRole('status').or(this.page.getByText(/success|saved|created|updated/i));
  }

  errorBanner(): Locator {
    // TODO(user): confirm the error banner. role=alert is the accessible default.
    return this.page.getByRole('alert');
  }
}
