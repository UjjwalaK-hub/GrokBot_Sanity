import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium, type BrowserContext, type Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';
import { hostnameOf } from '../guards/urls';
import { guardG1, guardG3Base, guardG4Names, guardG8Hygiene, guardG8Presence } from '../guards/guards';
import { loadEnv } from '../config/load-env';
import { QaBlockedError } from '../runtime/errors';
import { maskPasswordFields } from '../runtime/mask';
import { classifySsoScreen, mfaRequiredMessage } from './classify-sso';
import { isSignedIn } from './signed-in';
import { totpCode } from './totp';
import type { RoleId } from '../config/types';
import { confirmedLoginUrl } from '../pages/login.page';
import { LOCATORS, LOGIN_CONTROL_TOKENS, locatorFor, loginControlsConfirmed, requireAll } from '../pages/locators';
import { MicrosoftLoginPage } from '../pages/microsoft-login.page';

export function sessionIsFresh(file: string, maxAgeHours: number, now = Date.now()): boolean {
  if (!existsSync(file)) return false;
  const ageMs = now - statSync(file).mtimeMs;
  return ageMs >= 0 && ageMs < maxAgeHours * 60 * 60 * 1000;
}

export async function applyStorageState(context: BrowserContext, page: Page, file: string): Promise<void> {
  const state = JSON.parse(await readText(file)) as {
    cookies?: Parameters<BrowserContext['addCookies']>[0];
    origins?: { origin: string; localStorage: { name: string; value: string }[] }[];
  };
  if (state.cookies && state.cookies.length > 0) await context.addCookies(state.cookies);
  const origins = state.origins ?? [];
  if (origins.length > 0) {
    await page.addInitScript((stored) => {
      const browser = globalThis as {
        location?: { origin: string };
        localStorage?: { setItem: (name: string, value: string) => void };
      };
      const match = stored.find((entry) => entry.origin === browser.location?.origin);
      if (!match || !browser.localStorage) return;
      for (const item of match.localStorage) browser.localStorage.setItem(item.name, item.value);
    }, origins);
  }
}

export async function saveStorageState(context: BrowserContext, file: string): Promise<void> {
  mkdirSync(dirname(file), { recursive: true });
  await context.storageState({ path: file });
}

export function deleteStorageState(file: string): void {
  if (existsSync(file)) rmSync(file, { force: true });
}

export interface LoginOutcome {
  reused: boolean;
}

/**
 * QA-LOGIN routine. Throws QaBlockedError for MFA, auth failure, env down, or a guard breach.
 * Passwords and TOTP codes are never put on the error message.
 */
export async function performLogin(page: Page, env: EnvConfig, options: { ssoOnly?: boolean; role?: RoleId } = {}): Promise<LoginOutcome> {
  requireAll(LOGIN_CONTROL_TOKENS);
  const role = env.auth.roles.find((item) => item.id === (options.role ?? 'admin')) ?? env.auth.roles[0];
  if (!role) {
    throw blocked('CONFIG', 'S1', 'ENV auth.roles is empty', true);
  }
  const storage = role.storage_state_path;
  if (!options.ssoOnly && sessionIsFresh(storage, env.auth.session_max_age_hours)) {
    await applyStorageState(page.context(), page, storage);
    await page.goto(confirmedLoginUrl(env) ?? env.base_url, { waitUntil: 'domcontentloaded', timeout: env.timeouts_ms.navigation });
    if (await isSignedIn(page, env)) return { reused: true };
    deleteStorageState(storage);
    await page.context().clearCookies();
  }

  const username = requiredSecret(role.username_env);
  const password = requiredSecret(role.password_env);
  const authFailures: string[] = [];
  const appHost = hostnameOf(env.base_url);
  page.on('response', (response) => {
    const status = response.status();
    if ((status === 401 || status === 403) && hostnameOf(response.url()) === appHost) {
      authFailures.push(`${response.request().method()} ${status}`);
    }
  });
  let response;
  try {
    response = await page.goto(confirmedLoginUrl(env) ?? env.base_url, { waitUntil: 'domcontentloaded', timeout: env.timeouts_ms.navigation });
  } catch (error) {
    throw blocked('ENV-DOWN', 'S1', `Login page did not load: ${errorName(error)}`, true);
  }
  if (response && response.status() >= 500) {
    throw blocked('ENV-DOWN', 'S1', `Login page returned ${response.status()}`, true);
  }
  if (await isSignedIn(page, env)) {
    await saveStorageState(page.context(), storage);
    return { reused: false };
  }

  if (env.auth.method === 'email_password' && !options.ssoOnly) {
    await locatorFor(page, LOCATORS.loginEmail).fill(username);
    await locatorFor(page, LOCATORS.loginPassword).fill(password);
    await locatorFor(page, LOCATORS.loginSubmit).click();
    await settleOnApp(page, env);
    assertAuthOk(authFailures);
    await saveStorageState(page.context(), storage);
    return { reused: false };
  }
  if (!env.auth.methods.includes('microsoft_sso') && env.auth.method !== 'microsoft_sso') {
    throw blocked('CONFIG', 'S1', `ENV auth.method is ${env.auth.method}; this step requires Microsoft SSO or email/password`, true);
  }

  await locatorFor(page, LOCATORS.loginMicrosoft).click({ timeout: env.timeouts_ms.action });
  await page.waitForURL(/login\.microsoftonline\.com|login\.live\.com/, { timeout: env.timeouts_ms.sso_redirect }).catch(() => undefined);
  await completeMicrosoftScreens(page, env, username, password, role.totp_secret_env);
  await settleOnApp(page, env);
  assertAuthOk(authFailures);
  await saveStorageState(page.context(), storage);
  return { reused: false };
}

export async function runAuthCli(options: { root: string; envId: string; headed: boolean }): Promise<number> {
  const envId = options.envId.trim().toLowerCase();
  let env: EnvConfig;
  try {
    env = loadEnv(options.root, envId);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Could not load the ENV file');
    return 1;
  }
  const otherId = env.env_id === 'prod' ? 'preprod' : 'prod';
  let other: EnvConfig | null = null;
  try {
    other = loadEnv(options.root, otherId);
  } catch {
    other = null;
  }
  const guards = [
    guardG1(envId, env, null),
    guardG3Base(env, other),
    guardG4Names(env, other),
    guardG8Hygiene(options.root),
    guardG8Presence(env, (name) => Boolean(process.env[name]?.length)),
  ];
  const blockedGuard = guards.find((guard) => guard.status === 'BLOCK');
  if (blockedGuard) {
    console.error(`BLOCKED ${blockedGuard.id}: ${blockedGuard.message}`);
    return 1;
  }
  const prepared = await prepareRoleSessions(env, { headed: options.headed });
  for (const message of prepared.messages) console.log(message);
  return prepared.blocked ? 1 : 0;
}

export async function prepareRoleSessions(env: EnvConfig, options: { headed?: boolean } = {}): Promise<{ blocked: boolean; messages: string[] }> {
  if (!loginControlsConfirmed()) {
    const missing = LOGIN_CONTROL_TOKENS.flatMap((spec) => (spec.state === 'unconfirmed' ? [spec.token] : []));
    return { blocked: true, messages: [`BLOCKED UNCONFIRMED-LOCATOR: ${missing.join(' | ')}`] };
  }
  const messages: string[] = [];
  let blocked = false;
  const browser = await chromium.launch({ headless: !options.headed });
  try {
    for (const role of env.auth.roles) {
      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        const outcome = await performLogin(page, env, { role: role.id });
        messages.push(`${outcome.reused ? 'Reused' : 'Saved'} ${role.storage_state_path}`);
      } catch (error) {
        blocked = true;
        await maskPasswordFields(page);
        messages.push(error instanceof Error ? error.message : 'Login failed');
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  return { blocked, messages };
}

async function completeMicrosoftScreens(page: Page, env: EnvConfig, username: string, password: string, totpName: string): Promise<void> {
  const microsoft = new MicrosoftLoginPage(page);
  const deadline = Date.now() + env.timeouts_ms.sso_redirect;
  const seen = new Map<string, number>();
  const totpConfigured = Boolean(totpName && process.env[totpName]);
  while (Date.now() < deadline) {
    const url = page.url();
    const host = hostnameOf(url);
    const appHost = hostnameOf(env.base_url);
    if (host && appHost && host === appHost) return;
    if (host && host !== env.auth.sso_host && host !== 'login.live.com' && host !== 'login.microsoftonline.com' && host !== appHost) {
      throw blocked('GUARD-G3', 'S1', `SSO redirected to ${host}, which is not an allowed host`, true);
    }
    const text = await microsoft.bodyText();
    const screen = classifySsoScreen(text, url, totpConfigured);
    if (screen.kind === 'app') return;
    if (screen.kind === 'auth-error') {
      await maskPasswordFields(page);
      throw blocked('AUTH-FAILED', 'S1', `Microsoft rejected the sign-in (${screen.message})`, true);
    }
    if (screen.kind === 'mfa-human') {
      await maskPasswordFields(page);
      throw blocked('MFA-REQUIRED', 'S1', `${mfaRequiredMessage(env.env_id)} Prompt: ${screen.hint}.`, true);
    }
    if (screen.kind === 'unknown') {
      const previous = text;
      await page
        .waitForFunction(
          (seen) => {
            const root = (globalThis as { document?: { body?: { innerText?: string } } }).document;
            return (root?.body?.innerText ?? '') !== seen;
          },
          previous,
          { timeout: Math.max(1, deadline - Date.now()) },
        )
        .catch(() => undefined);
      continue;
    }
    const signature = `${screen.kind}:${url.split('?')[0] ?? url}`;
    const count = (seen.get(signature) ?? 0) + 1;
    seen.set(signature, count);
    if (count > 3) {
      throw blocked('AUTH-FAILED', 'S1', `Microsoft login stayed on ${screen.kind}`, true);
    }
    if (screen.kind === 'pick-account') {
      await microsoft.chooseAccount(username);
    } else if (screen.kind === 'email') {
      await microsoft.submitEmail(username);
    } else if (screen.kind === 'password') {
      await microsoft.submitPassword(password);
    } else if (screen.kind === 'kmsi') {
      await microsoft.staySignedIn();
    } else if (screen.kind === 'totp') {
      const secret = process.env[totpName] ?? '';
      await microsoft.submitTotp(totpCode(secret));
    } else {
      continue;
    }
    await page.waitForLoadState('domcontentloaded').catch(() => undefined);
  }
  if (/login\.microsoftonline\.com|login\.live\.com/i.test(page.url())) {
    await maskPasswordFields(page);
    throw blocked('MFA-REQUIRED', 'S1', mfaRequiredMessage(env.env_id), true);
  }
  throw blocked('ENV-DOWN', 'S1', 'Timed out waiting for Microsoft SSO to return to the application', true);
}

async function settleOnApp(page: Page, env: EnvConfig): Promise<void> {
  const baseHost = hostnameOf(env.base_url);
  await page.waitForURL((url) => hostnameOf(url.toString()) === baseHost, { timeout: env.timeouts_ms.sso_redirect }).catch(() => undefined);
  const host = hostnameOf(page.url());
  if (!host || host !== baseHost) {
    throw blocked('GUARD-G4', 'S1', `After login the host is ${host ?? 'unknown'}, expected ${baseHost ?? env.base_url}`, true);
  }
  if (!(await isSignedIn(page, env))) {
    throw blocked('AUTH-FAILED', 'S1', 'Sign-in did not reach a signed-in application page', true);
  }
  if (env.auth.post_login_marker) {
    const marker = page.getByText(env.auth.post_login_marker);
    if (!(await marker.first().isVisible().catch(() => false))) {
      throw blocked('GUARD-G4', 'S1', 'The environment marker is not visible after login', true);
    }
  }
}

function assertAuthOk(authFailures: string[]): void {
  if (authFailures.length > 0) {
    throw blocked('APP-ERROR', 'S1', `Application returned ${authFailures.join(', ')} right after login`, true);
  }
}

function requiredSecret(name: string): string {
  const value = process.env[name];
  if (!value) throw blocked('GUARD-G8', 'S1', `Missing credential env var ${name}. The value is not printed.`, true);
  return value;
}

function blocked(reasonCode: string, severity: 'S1' | 'S2', message: string, stopRun: boolean): QaBlockedError {
  return new QaBlockedError({ status: 'BLOCKED', reasonCode, severity, message, stopRun });
}

function errorName(error: unknown): string {
  if (error instanceof Error) return error.name;
  return 'error';
}

async function readText(file: string): Promise<string> {
  const { readFile } = await import('node:fs/promises');
  return readFile(file, 'utf8');
}
