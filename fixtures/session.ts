import fs from 'node:fs';
import path from 'node:path';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { readEnv } from '../config/env';
import { experienceCloudApp } from '../config/rules';
import { AppChooserPage } from '../pages/app-chooser.page';
import { DashboardPage } from '../pages/dashboard.page';
import { LoginPage } from '../pages/login.page';

export type RoleName = 'Admin' | 'Facilitator';

const MAX_AGE_MS = 20 * 60 * 1000;

type SavedState = {
  cookies: Parameters<BrowserContext['addCookies']>[0];
  origins?: { origin: string; localStorage: { name: string; value: string }[] }[];
};

export function parseRole(value: string): RoleName {
  if (value === 'Admin' || value === 'Facilitator') return value;
  throw new Error(`Unknown role "${value}". Expected Admin or Facilitator.`);
}

export function storagePath(role: RoleName): string {
  return path.join('storage', `${role.toLowerCase()}.json`);
}

function isFresh(file: string): boolean {
  if (!fs.existsSync(file)) return false;
  return Date.now() - fs.statSync(file).mtimeMs < MAX_AGE_MS;
}

export async function ensureStorageState(browser: Browser, role: RoleName): Promise<string> {
  const file = storagePath(role);
  if (isFresh(file)) return file;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    const env = readEnv();
    const email = role === 'Admin' ? env.adminEmail : env.facilitatorEmail;
    const password = role === 'Admin' ? env.adminPassword : env.facilitatorPassword;
    const login = new LoginPage(page);
    await login.open();
    await login.signIn(email, password);
    const chooser = new AppChooserPage(page);
    await chooser.expectVisible();
    await chooser.openApp(experienceCloudApp);
    const dashboard = new DashboardPage(page);
    if (role === 'Admin') await dashboard.expectAdminHome();
    else await dashboard.expectFacilitatorHome();
    const temporary = `${file}.${process.pid}.tmp`;
    await context.storageState({ path: temporary });
    fs.renameSync(temporary, file);
  } finally {
    await context.close();
  }
  return file;
}

export async function applyStorageState(page: Page, file: string): Promise<void> {
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as SavedState;
  if (state.cookies.length > 0) {
    await page.context().addCookies(state.cookies);
  }
  const baseUrl = readEnv().baseUrl;
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  for (const origin of state.origins ?? []) {
    if (!baseUrl.startsWith(origin.origin)) continue;
    await page.evaluate((items) => {
      for (const item of items) {
        localStorage.setItem(item.name, item.value);
      }
    }, origin.localStorage);
    await page.reload({ waitUntil: 'domcontentloaded' });
  }
}

export async function authenticate(page: Page, browser: Browser, role: RoleName, refresh = true): Promise<void> {
  const file = await ensureStorageState(browser, role);
  await applyStorageState(page, file);
  if (refresh && (await new LoginPage(page).formIsVisible())) {
    fs.rmSync(file, { force: true });
    await authenticate(page, browser, role, false);
  }
}
