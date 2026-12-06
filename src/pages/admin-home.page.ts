import { expect, type Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';
import { urlPath } from '../guards/urls';
import {
  CONFIRMED_COPY,
  LOCATORS,
  locatorFor,
  requireAll,
  ROUTES,
  type LocatorToken,
} from './locators';

/**
 * Admin home after "Admin portal". There is no left sidebar.
 * Known destinations are checked by URL only. Page content stays unconfirmed.
 */
export class AdminHomePage {
  constructor(private readonly page: Page) {}

  async expectDashboard(env: EnvConfig): Promise<void> {
    await this.expectPath(ROUTES.adminHome, env);
    const timeout = env.timeouts_ms.assertion;
    await expect(locatorFor(this.page, LOCATORS.signedInMarker)).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.notifications)).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.openApps)).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.dashboard)).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.newClient)).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.recentActivity)).toBeVisible({ timeout });
  }

  async openMainNavigation(env: EnvConfig): Promise<void> {
    await this.expectCards(env);
    await this.openAndReturn(LOCATORS.homeLibrary, ROUTES.library, env);
    const facilitator = locatorFor(this.page, LOCATORS.homeFacilitator);
    const count = await facilitator.count();
    if (count !== 2) {
      throw new Error(`Expected the Facilitator banner link and the Facilitator card, saw ${count}`);
    }
    for (let index = 0; index < count; index += 1) {
      await locatorFor(this.page, LOCATORS.homeFacilitator).nth(index).click({ timeout: env.timeouts_ms.action });
      await this.expectPath(ROUTES.openFacilitator, env);
      await this.returnHome(env);
    }
    // URL checks above are the confirmed part. Destination page content is not confirmed.
    requireAll([LOCATORS.libraryDestination, LOCATORS.facilitatorDestination, LOCATORS.administrationDestination]);
  }

  private async expectCards(env: EnvConfig): Promise<void> {
    const timeout = env.timeouts_ms.assertion;
    await expect(locatorFor(this.page, LOCATORS.homeAdministration)).toBeVisible({ timeout });
    await expect(this.page.getByText(CONFIRMED_COPY.administrationSubtitle, { exact: true })).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.homeAdminShortcut)).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.homeUsersShortcut)).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.homeProfileShortcut)).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.homeAgentGarden)).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.homeLibrary)).toBeVisible({ timeout });
    await expect(this.page.getByText(CONFIRMED_COPY.librarySubtitle, { exact: true })).toBeVisible({ timeout });
    await expect(locatorFor(this.page, LOCATORS.homeFacilitator)).toHaveCount(2, { timeout });
    await expect(this.page.getByText(CONFIRMED_COPY.facilitatorSubtitle, { exact: true })).toBeVisible({ timeout });
  }

  private async openAndReturn(spec: LocatorToken, path: string, env: EnvConfig): Promise<void> {
    await locatorFor(this.page, spec).click({ timeout: env.timeouts_ms.action });
    await this.expectPath(path, env);
    await this.returnHome(env);
  }

  private async returnHome(env: EnvConfig): Promise<void> {
    const home = new URL(ROUTES.adminHome, env.base_url).toString();
    await this.page.goto(home, { waitUntil: 'domcontentloaded', timeout: env.timeouts_ms.navigation });
    await locatorFor(this.page, LOCATORS.signedInMarker).waitFor({
      state: 'visible',
      timeout: env.timeouts_ms.navigation,
    });
  }

  private async expectPath(path: string, env: EnvConfig): Promise<void> {
    await expect(this.page).toHaveURL((url) => urlPath(url.toString()) === path, {
      timeout: env.timeouts_ms.navigation,
    });
  }

  async signOut(env: EnvConfig): Promise<void> {
    await locatorFor(this.page, LOCATORS.signedInMarker).click({ timeout: env.timeouts_ms.action });
    await locatorFor(this.page, LOCATORS.signOut).click({ timeout: env.timeouts_ms.action });
  }
}
