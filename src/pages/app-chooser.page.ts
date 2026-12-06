import { expect, type Page } from '@playwright/test';
import type { EnvConfig, RoleId } from '../config/types';
import { urlPath } from '../guards/urls';
import { CONFIRMED_COPY, LOCATORS, locatorFor, requireConfirmed, ROUTES } from './locators';

/**
 * After email/password submit the URL stays on /login and the app chooser is shown.
 * Admin chooses "Admin portal". Facilitator chooses "Facilitator app".
 * The Facilitator landing route is not confirmed, so that role stops before the click.
 */
export class AppChooserPage {
  constructor(private readonly page: Page) {}

  async choose(role: RoleId, env: EnvConfig): Promise<void> {
    const timeout = env.timeouts_ms.navigation;
    await expect(locatorFor(this.page, LOCATORS.appChooserHeading)).toBeVisible({ timeout });
    await expect(this.page.getByText(CONFIRMED_COPY.appChooserPrompt, { exact: true })).toBeVisible({
      timeout: env.timeouts_ms.assertion,
    });
    const path = urlPath(this.page.url());
    if (path !== ROUTES.login) {
      throw new Error(`App chooser URL path is ${path}; expected ${ROUTES.login}`);
    }
    await expect(locatorFor(this.page, LOCATORS.appChooserDashboard)).toBeVisible({ timeout: env.timeouts_ms.assertion });
    const button = role === 'admin' ? LOCATORS.appChooserAdmin : LOCATORS.appChooserFacilitator;
    await expect(locatorFor(this.page, button)).toBeVisible({ timeout: env.timeouts_ms.assertion });
    if (role === 'facilitator') requireConfirmed(LOCATORS.landingFacilitator);
    await locatorFor(this.page, button).click({ timeout: env.timeouts_ms.action });
  }
}
