import { TOTP } from 'otpauth';

/** Current TOTP code. Never log the return value. */
export function totpCode(secret: string, timestamp = Date.now()): string {
  const totp = new TOTP({
    secret: secret.replace(/\s+/g, ''),
    digits: 6,
    period: 30,
    algorithm: 'SHA1',
  });
  return totp.generate({ timestamp });
}
