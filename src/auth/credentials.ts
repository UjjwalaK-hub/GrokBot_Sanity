import type { EnvConfig, RoleCredential } from '../config/types';
import { QaBlockedError } from '../runtime/errors';

export interface ResolvedCredentialNames {
  usernameEnv: string;
  passwordEnv: string;
  totpEnv: string;
  fallback: boolean;
  note: string | null;
}

/**
 * Pre-prod only: one test account can open Admin and Facilitator.
 * When both Facilitator username and password env vars are unset, and the Admin pair is set,
 * Facilitator sign-in reads the Admin env vars. Prod never falls back.
 * The note names env vars only. It never includes a credential value.
 */
export function resolveCredentialNames(
  env: EnvConfig,
  role: RoleCredential,
  isSet: (name: string) => boolean,
): ResolvedCredentialNames {
  const own: ResolvedCredentialNames = {
    usernameEnv: role.username_env,
    passwordEnv: role.password_env,
    totpEnv: role.totp_secret_env,
    fallback: false,
    note: null,
  };
  if (env.env_id !== 'preprod' || role.id !== 'facilitator') return own;
  if (isSet(role.username_env) || isSet(role.password_env)) return own;
  const admin = env.auth.roles.find((item) => item.id === 'admin');
  if (!admin || !isSet(admin.username_env) || !isSet(admin.password_env)) return own;
  return {
    usernameEnv: admin.username_env,
    passwordEnv: admin.password_env,
    totpEnv: role.totp_secret_env,
    fallback: true,
    note: facilitatorFallbackNote(admin, role),
  };
}

export function facilitatorFallbackNote(admin: RoleCredential, facilitator: RoleCredential): string {
  return `Facilitator sign-in is using the pre-prod Admin credential env vars (${admin.username_env}, ${admin.password_env}) because ${facilitator.username_env} and ${facilitator.password_env} are unset. Values are not printed.`;
}

export function readRoleCredentials(
  env: EnvConfig,
  role: RoleCredential,
): { username: string; password: string; totpEnv: string } {
  const resolved = resolveCredentialNames(env, role, (name) => Boolean(process.env[name]?.length));
  if (resolved.fallback && resolved.note) console.log(resolved.note);
  const username = process.env[resolved.usernameEnv] ?? '';
  const password = process.env[resolved.passwordEnv] ?? '';
  if (!username || !password) {
    const missing = !username ? resolved.usernameEnv : resolved.passwordEnv;
    throw new QaBlockedError({
      status: 'BLOCKED',
      reasonCode: 'GUARD-G8',
      severity: 'S1',
      message: `Missing credential env var ${missing}. The value is not printed.`,
      stopRun: true,
    });
  }
  return { username, password, totpEnv: resolved.totpEnv };
}
