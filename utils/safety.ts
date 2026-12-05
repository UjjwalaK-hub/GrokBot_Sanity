import { readEnv } from '../config/env';

export const AUTOMATION_PREFIX = 'AUTO_SMOKE_';

export function buildLabel(kind: string, now = Date.now(), worker = 0): string {
  const safeKind = kind.replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'entity';
  return `${AUTOMATION_PREFIX}${now}_${worker}_${safeKind}`;
}

export function assertAutomationLabel(name: string): void {
  if (!name.startsWith(AUTOMATION_PREFIX)) {
    throw new Error(`Refusing to mutate "${name}" because it is not labelled ${AUTOMATION_PREFIX}.`);
  }
}

export function syntheticMemberEmail(now = Date.now()): string {
  return `auto.smoke.${now}@example.com`;
}

export function assertSyntheticMember(email: string): void {
  if (!/^auto\.smoke\.\d+@example\.com$/.test(email)) {
    throw new Error(`Refusing to add "${email}". Only auto.smoke.<timestamp>@example.com is allowed.`);
  }
}

export function assertWritesAllowed(action: string): void {
  if (readEnv().readOnly) {
    throw new Error(`READ_ONLY/DRY_RUN blocked ${action}.`);
  }
}

/** Wrong-password stand-in. Never a real credential. */
export const INVALID_LOGIN_EMAIL = 'auto.smoke.invalid@example.com';
export const INVALID_LOGIN_PASSWORD = 'not-the-real-password';
