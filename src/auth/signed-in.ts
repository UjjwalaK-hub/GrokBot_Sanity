import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';
import { hostnameOf } from '../guards/urls';
import { isUnconfirmed } from '../pages/locators';

/**
 * Signed-in check from QA-LOGIN step 6.
 * The shipped preprod post_login_url_pattern also matches the login page (it is the base URL),
 * so an empty post_login_marker still requires the login heading to be gone.
 */
export async function isSignedIn(page: Page, env: EnvConfig): Promise<boolean> {
  const url = page.url();
  const host = hostnameOf(url);
  const baseHost = hostnameOf(env.base_url);
  if (!host || !baseHost || host !== baseHost) return false;
  if (isUnconfirmed(env.auth.post_login_marker) || isUnconfirmed(env.auth.post_login_url_pattern)) return false;
  if (env.auth.post_login_url_pattern) {
    let pattern: RegExp;
    try {
      pattern = new RegExp(env.auth.post_login_url_pattern);
    } catch {
      return false;
    }
    if (!pattern.test(url)) return false;
  }
  if (env.auth.post_login_marker) {
    const marker = page.getByText(env.auth.post_login_marker, { exact: false });
    if (!(await marker.first().isVisible().catch(() => false))) return false;
    return true;
  }
  const heading = page.getByRole('heading', { name: env.auth.login_page.heading_text, exact: true });
  const headingVisible = await heading.isVisible().catch(() => false);
  return !headingVisible;
}
