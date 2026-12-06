import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';
import { hostnameOf } from '../guards/urls';
import { isUnconfirmed, LOCATORS, locatorFor } from '../pages/locators';

/**
 * Signed-in check from QA-LOGIN step 6.
 * Pre-prod: the admin home URL matches post_login_url_pattern, and the marker is the
 * "User menu" button (its visible text is initials, so this is getByRole, not getByText).
 * The app chooser stays on /login and does not count as signed in.
 */
export async function isSignedIn(page: Page, env: EnvConfig): Promise<boolean> {
  const url = page.url();
  const host = hostnameOf(url);
  const baseHost = hostnameOf(env.base_url);
  if (!host || !baseHost || host !== baseHost) return false;
  if (isUnconfirmed(env.auth.post_login_url_pattern) || LOCATORS.signedInMarker.state !== 'confirmed') return false;
  if (env.auth.post_login_url_pattern) {
    let pattern: RegExp;
    try {
      pattern = new RegExp(env.auth.post_login_url_pattern);
    } catch {
      return false;
    }
    if (!pattern.test(url)) return false;
  }
  return locatorFor(page, LOCATORS.signedInMarker).isVisible().catch(() => false);
}
