import { expect } from '@playwright/test';
import { isPlaceholder, readEnv } from '../config/env';
import { absoluteUrl } from '../config/routes';
import { authenticate, parseRole } from '../fixtures/session';
import { AppChooserPage } from '../pages/app-chooser.page';
import { DashboardPage } from '../pages/dashboard.page';
import { LoginPage } from '../pages/login.page';
import { ShellPage } from '../pages/shell.page';
import { UserManagementPage } from '../pages/user-management.page';
import { readGuard } from '../utils/network-guard';
import { INVALID_LOGIN_EMAIL, INVALID_LOGIN_PASSWORD } from '../utils/safety';
import { Given, Then, When } from './bdd';

Given('I open the studio', async ({ page }) => {
  await page.goto(readEnv().baseUrl, { waitUntil: 'domcontentloaded' });
  const login = new LoginPage(page);
  await expect(login.loc('login.form').or(login.loc('shell.sidebar')).or(login.loc('chooser.root'))).toBeVisible();
});

Given('I open the login page', async ({ page }) => {
  await new LoginPage(page).open();
});

When('I sign in as {string}', async ({ page }, roleName: string) => {
  const role = parseRole(roleName);
  const env = readEnv();
  const email = role === 'Admin' ? env.adminEmail : env.facilitatorEmail;
  const password = role === 'Admin' ? env.adminPassword : env.facilitatorPassword;
  await new LoginPage(page).signIn(email, password);
});

When('I sign in with an unknown email', async ({ page }) => {
  await new LoginPage(page).signIn(INVALID_LOGIN_EMAIL, INVALID_LOGIN_PASSWORD);
});

Then('I see a login error', async ({ page }) => {
  await new LoginPage(page).expectError();
});

Then('I see the app chooser', async ({ page }) => {
  await new AppChooserPage(page).expectVisible();
});

Then('the app chooser lists {string}', async ({ page }, name: string) => {
  await new AppChooserPage(page).expectLists(name);
});

When('I open the {string} app', async ({ page }, name: string) => {
  await new AppChooserPage(page).openApp(name);
});

Then('I land on the admin home', async ({ page }) => {
  await new DashboardPage(page).expectAdminHome();
});

Then('I land on the facilitator home', async ({ page }) => {
  await new DashboardPage(page).expectFacilitatorHome();
});

Given('I am authenticated as {string}', async ({ page, browser, bag }, roleName: string) => {
  const role = parseRole(roleName);
  bag.role = role;
  await authenticate(page, browser, role);
  await new ShellPage(page).expectAppShell();
});

Then('I am on the login page', async ({ page }) => {
  await new LoginPage(page).expectForm();
});

Then('there are no console errors', async ({ page }) => {
  const errors = readGuard(page).consoleErrors;
  expect(errors, errors.join('\n')).toEqual([]);
});

Then('key network calls did not return 5xx', async ({ page }) => {
  const errors = readGuard(page).serverErrors;
  expect(errors, errors.join('\n')).toEqual([]);
});

Given('I am working in the designated test client', async ({ page, $testInfo }) => {
  if (isPlaceholder(readEnv().testClientName)) {
    $testInfo.annotations.push({ type: 'TEST_CLIENT', description: 'TEST_CLIENT_NAME is not set' });
    $testInfo.skip(true, 'TEST_CLIENT_NAME is not set. Refusing to touch data outside a designated test client.');
  }
  await new ShellPage(page).useDesignatedTestClient();
});

When('I open user management directly', async ({ page }) => {
  await new UserManagementPage(page).openDirect();
});

Then('I see an access denied state', async ({ page }) => {
  await new UserManagementPage(page).expectAccessDenied();
});

When('I log out', async ({ page }) => {
  await new ShellPage(page).logout();
});

Then('a protected page redirects to login', async ({ page }) => {
  await page.goto(absoluteUrl('/dashboard'), { waitUntil: 'domcontentloaded' });
  await new LoginPage(page).expectForm();
});

When('the session is expired', async ({ page }) => {
  await page.context().clearCookies();
  await page.goto(readEnv().baseUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(absoluteUrl('/dashboard'), { waitUntil: 'domcontentloaded' });
});
