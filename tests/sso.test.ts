import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifySsoScreen, mfaRequiredMessage } from '../src/auth/classify-sso';
import { totpCode } from '../src/auth/totp';

test('Microsoft MFA and auth errors stop instead of guessing', () => {
  assert.equal(classifySsoScreen('Approve sign-in request', 'https://login.microsoftonline.com/x', false).kind, 'mfa-human');
  assert.equal(classifySsoScreen('Enter the number you see in the app', 'https://login.microsoftonline.com/x', true).kind, 'mfa-human');
  assert.equal(classifySsoScreen('Use your passkey to sign in', 'https://login.microsoftonline.com/x', true).kind, 'mfa-human');
  assert.equal(classifySsoScreen('Enter the code displayed in the authenticator app', 'https://login.microsoftonline.com/x', true).kind, 'totp');
  assert.equal(classifySsoScreen('Enter the verification code', 'https://login.microsoftonline.com/x', false).kind, 'mfa-human');
  assert.equal(classifySsoScreen('Your account or password is incorrect', 'https://login.microsoftonline.com/x', false).kind, 'auth-error');
  assert.equal(classifySsoScreen('Stay signed in?', 'https://login.microsoftonline.com/x', false).kind, 'kmsi');
  assert.match(mfaRequiredMessage('preprod'), /npm run auth:preprod/);
  assert.match(mfaRequiredMessage('preprod'), /\.auth\/preprod-admin\.storageState\.json/);
  assert.match(mfaRequiredMessage('preprod'), /BLOCKED/);
});

test('TOTP helper returns a 6 digit code and does not throw', () => {
  const code = totpCode('JBSWY3DPEHPK3PXP', Date.parse('2026-12-05T09:00:00Z'));
  assert.match(code, /^\d{6}$/);
});
