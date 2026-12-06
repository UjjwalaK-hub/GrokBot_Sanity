import { expect, type Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';
import { containsPlaceholder } from '../guards/urls';
import { isUnconfirmed, LOCATORS, locatorFor } from './locators';

/**
 * The only confirmed navigation target is the pre-prod login URL from the owner:
 * https://admintest.bts-studio.com/login
 * Prod has no confirmed login path.
 */
export function confirmedLoginUrl(env: EnvConfig): string | null {
  if (containsPlaceholder(env.base_url) || containsPlaceholder(env.auth.login_path)) return null;
  if (isUnconfirmed(env.auth.login_path)) return null;
  return new URL(env.auth.login_path, env.base_url).toString();
}

/** Pre-prod login form confirmed on 2026-12-06. Email and password are labels, not placeholders. */
export class LoginPage {
  constructor(private readonly page: Page) {}

  async submitEmailPassword(env: EnvConfig, username: string, password: string): Promise<void> {
    const timeout = env.timeouts_ms.navigation;
    await expect(locatorFor(this.page, LOCATORS.loginHeading)).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.loginMicrosoft)).toBeVisible({ timeout: env.timeouts_ms.assertion });
    await locatorFor(this.page, LOCATORS.loginEmail).fill(username);
    await locatorFor(this.page, LOCATORS.loginPassword).fill(password);
    await locatorFor(this.page, LOCATORS.loginSubmit).click({ timeout: env.timeouts_ms.action });
  }

  async clickMicrosoft(env: EnvConfig): Promise<void> {
    await locatorFor(this.page, LOCATORS.loginMicrosoft).click({ timeout: env.timeouts_ms.action });
  }
}
