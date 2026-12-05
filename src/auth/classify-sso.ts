export type SsoScreen =
  | { kind: 'app' }
  | { kind: 'pick-account' }
  | { kind: 'email' }
  | { kind: 'password' }
  | { kind: 'kmsi' }
  | { kind: 'totp' }
  | { kind: 'mfa-human'; hint: string }
  | { kind: 'auth-error'; message: string }
  | { kind: 'unknown' };

const AUTH_ERROR = [
  /your account or password is incorrect/i,
  /account (has been )?locked/i,
  /you don.?t have access/i,
  /you do not have access/i,
  /AADSTS\d+/,
];

const HUMAN_MFA: { re: RegExp; hint: string }[] = [
  { re: /approve sign-?in request/i, hint: 'Authenticator approval' },
  { re: /enter the number/i, hint: 'number matching' },
  { re: /we.?ll send a (sign-?in )?notification|open your authenticator app and approve/i, hint: 'push approval' },
  { re: /passkey|windows hello|security key|fido/i, hint: 'passkey or security key' },
  { re: /text \+?\d|send a (text|code) to|sms|call your phone|phone call/i, hint: 'phone or SMS' },
  { re: /verify your identity/i, hint: 'identity verification' },
  { re: /need more information|consent on behalf|permissions requested/i, hint: 'consent or conditional access' },
];

const TOTP = /enter (the |your )?(verification |authenticator |one-time )?code|one-time (password|code)|otp code/i;

/**
 * Classify a Microsoft login screen. Anything a script must not answer
 * (push, number match, passkey, SMS, consent) is `mfa-human`.
 */
export function classifySsoScreen(text: string, url: string, totpConfigured: boolean): SsoScreen {
  const body = text.replace(/\s+/g, ' ').trim();
  const onMicrosoft = /login\.microsoftonline\.com|login\.live\.com/i.test(url);
  if (!onMicrosoft && /^https?:\/\//i.test(url)) return { kind: 'app' };

  for (const pattern of AUTH_ERROR) {
    const match = pattern.exec(body);
    if (match) return { kind: 'auth-error', message: match[0] };
  }
  for (const entry of HUMAN_MFA) {
    if (entry.re.test(body)) return { kind: 'mfa-human', hint: entry.hint };
  }
  if (TOTP.test(body)) {
    return totpConfigured ? { kind: 'totp' } : { kind: 'mfa-human', hint: 'verification code' };
  }
  if (/stay signed in/i.test(body)) return { kind: 'kmsi' };
  if (/pick an account/i.test(body)) return { kind: 'pick-account' };
  if (/enter password|password/i.test(body) && /sign in/i.test(body)) return { kind: 'password' };
  if (/enter (your )?email|sign in\s*$/i.test(body) || /loginfmt/i.test(body)) return { kind: 'email' };
  if (onMicrosoft) return { kind: 'unknown' };
  return { kind: 'unknown' };
}

export function mfaRequiredMessage(envId: string, role = 'admin'): string {
  return `MFA required without a configured TOTP. The run is BLOCKED. Refresh .auth/${envId}-${role}.storageState.json with "npm run auth:${envId}" on a machine with a display.`;
}
