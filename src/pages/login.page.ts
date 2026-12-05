import type { EnvConfig } from '../config/types';
import { containsPlaceholder } from '../guards/urls';
import { isUnconfirmed } from './locators';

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
