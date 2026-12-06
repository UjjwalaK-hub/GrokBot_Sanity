import { createBdd } from 'playwright-bdd';
import { expect } from '@playwright/test';
import { performLogin } from '../auth/login-flow';
import type { RoleId } from '../config/types';
import { test } from '../fixtures';
import { STEP } from '../gherkin/catalogue';
import { urlPath } from '../guards/urls';
import { AdminHomePage } from '../pages/admin-home.page';
import { CONFIG_GAPS, LOCATORS, LOGIN_CONTROL_TOKENS, locatorFor, requireAll, requireConfirmed, ROUTES } from '../pages/locators';
import { confirmedLoginUrl } from '../pages/login.page';
import { QaBlockedError } from '../runtime/errors';
import { runStep } from './support';

const { Given, When, Then } = createBdd(test);

function roleId(value: string): RoleId {
  if (value === 'admin' || value === 'facilitator') return value;
  throw new QaBlockedError({
    status: 'BLOCKED',
    reasonCode: 'CONFIG',
    severity: 'S2',
    message: `Unknown role "${value}". The owner confirmed Admin and Facilitator only.`,
    stopRun: false,
  });
}

function missingConfig(token: string): never {
  throw new QaBlockedError({
    status: 'BLOCKED',
    reasonCode: 'UNCONFIRMED-LOCATOR',
    severity: 'S2',
    message: token,
    expected: 'a value supplied by the owner',
    actual: token,
    stopRun: false,
  });
}

Given(STEP.envLoaded, async ({ qa }) => {
  await runStep(qa, 'ENV file is loaded', async () => {
    if (!qa.env.base_url) throw new Error('ENV file has no base_url');
  }, 'S1');
});

Given(STEP.guardsPass, async ({ qa }) => {
  await qa.assertClear();
});

When(STEP.openLogin, async ({ page, qa }) => {
  await runStep(qa, 'open the confirmed login URL', async () => {
    const url = confirmedLoginUrl(qa.env);
    if (!url) requireConfirmed(LOCATORS.prodLoginPath);
    await page.context().clearCookies();
    const response = await page.goto(url ?? qa.env.base_url, { waitUntil: 'domcontentloaded' });
    if (response && response.status() >= 500) throw new Error(`Login URL returned ${response.status()}`);
  }, 'S1');
});

When(STEP.signIn, async ({ page, qa }, role: string) => {
  await runStep(qa, `sign in as ${role}`, async () => {
    const id = roleId(role);
    requireAll(LOGIN_CONTROL_TOKENS);
    await performLogin(page, qa.env, { role: id });
  }, 'S1');
});

When(STEP.signInInvalid, async ({ qa }, role: string) => {
  await runStep(qa, `invalid sign-in as ${role}`, async () => {
    roleId(role);
    requireAll([LOCATORS.loginEmail, LOCATORS.loginPassword, LOCATORS.loginSubmit, LOCATORS.invalidLoginError]);
  }, 'S1');
});

Then(STEP.appChooser, async ({ page, qa }, role: string) => {
  await runStep(qa, `app chooser routes ${role}`, async () => {
    const id = roleId(role);
    if (id === 'facilitator') {
      requireConfirmed(LOCATORS.landingFacilitator);
      return;
    }
    requireAll([LOCATORS.appChooserAdmin, LOCATORS.signedInMarker, LOCATORS.dashboard]);
    const path = urlPath(page.url());
    if (path !== ROUTES.adminHome) throw new Error(`Admin landing path is ${path}; expected ${ROUTES.adminHome}`);
    await expect(locatorFor(page, LOCATORS.signedInMarker)).toBeVisible({ timeout: qa.env.timeouts_ms.assertion });
  }, 'S1');
});

Then(STEP.dashboard, async ({ page, qa }) => {
  await runStep(qa, 'dashboard renders', async () => {
    await new AdminHomePage(page).expectDashboard(qa.env);
  }, 'S1');
});

Then(STEP.homeNav, async ({ page, qa }) => {
  await runStep(qa, 'home cards and links open', async () => {
    await new AdminHomePage(page).openMainNavigation(qa.env);
  }, 'S1');
});

When(STEP.signOut, async ({ page, qa }) => {
  await runStep(qa, 'sign out', async () => {
    requireConfirmed(LOCATORS.signOut);
    await new AdminHomePage(page).signOut(qa.env);
    qa.invalidateSession();
  }, 'S1');
});

Then(STEP.sessionExpired, async ({ qa }) => {
  await runStep(qa, 'expired session returns to the login URL', async () => {
    requireConfirmed(LOCATORS.sessionExpiry);
  }, 'S1');
});

Then(STEP.signInRejected, async ({ qa }) => {
  await runStep(qa, 'sign-in is rejected', async () => {
    requireConfirmed(LOCATORS.invalidLoginError);
  }, 'S2');
});

Then(STEP.roleAllowed, async ({ qa }, role: string) => {
  await runStep(qa, `${role} reaches an admin-only area`, async () => {
    roleId(role);
    requireConfirmed(LOCATORS.adminOnlyArea);
  }, 'S1');
});

Then(STEP.roleRefused, async ({ qa }, role: string) => {
  await runStep(qa, `${role} is refused an admin-only area`, async () => {
    roleId(role);
    requireConfirmed(LOCATORS.adminOnlyArea);
  }, 'S1');
});

Then(STEP.userList, async ({ qa }) => {
  await runStep(qa, 'user management lists users', async () => {
    requireConfirmed(LOCATORS.userList);
  }, 'S2');
});

When(STEP.userSearch, async ({ qa }) => {
  await runStep(qa, 'search user management', async () => {
    requireConfirmed(LOCATORS.userSearch);
    if (!process.env.QA_USER_SEARCH) missingConfig(CONFIG_GAPS.userSearch);
  }, 'S2');
});

When(STEP.openUser, async ({ qa }) => {
  await runStep(qa, 'open a user', async () => {
    requireConfirmed(LOCATORS.userRow);
  }, 'S2');
});

Then(STEP.cohortList, async ({ qa }) => {
  await runStep(qa, 'cohort list', async () => {
    requireConfirmed(LOCATORS.cohortList);
  }, 'S2');
});

Then(STEP.cohortArchived, async ({ qa }) => {
  await runStep(qa, 'archived cohort tab', async () => {
    requireConfirmed(LOCATORS.cohortArchivedTab);
  }, 'S2');
});

When(STEP.createJourney, async ({ qa }) => {
  await runStep(qa, 'create a journey', async () => {
    qa.assertWritesAllowed();
    requireAll([LOCATORS.journeyCreate, LOCATORS.journeyNameField]);
    qa.trackNewEntity('journey');
  }, 'S1');
});

When(STEP.addStage, async ({ qa }) => {
  await runStep(qa, 'add a stage', async () => {
    qa.assertWritesAllowed();
    requireConfirmed(LOCATORS.journeyStageAdd);
  }, 'S1');
});

When(STEP.addNode, async ({ qa }) => {
  await runStep(qa, 'add a node', async () => {
    qa.assertWritesAllowed();
    requireConfirmed(LOCATORS.journeyNodeAdd);
  }, 'S1');
});

When(STEP.saveDraft, async ({ qa }) => {
  await runStep(qa, 'save draft', async () => {
    qa.assertWritesAllowed();
    requireConfirmed(LOCATORS.journeySaveDraft);
  }, 'S1');
});

When(STEP.reorder, async ({ qa }) => {
  await runStep(qa, 'reorder journey content', async () => {
    qa.assertWritesAllowed();
    requireConfirmed(LOCATORS.journeyReorder);
  }, 'S1');
});

Then(STEP.blueprintOr, async ({ qa }) => {
  await runStep(qa, 'OR logic is absent', async () => {
    requireConfirmed(LOCATORS.blueprintOr);
  }, 'S2');
});

Then(STEP.blueprintHideShow, async ({ qa }) => {
  await runStep(qa, 'Hide/Show is absent', async () => {
    requireConfirmed(LOCATORS.blueprintHideShow);
  }, 'S2');
});

Then(STEP.blueprintDates, async ({ qa }) => {
  await runStep(qa, 'static dates are absent', async () => {
    requireConfirmed(LOCATORS.blueprintStaticDates);
  }, 'S2');
});

Then(STEP.cohortOverride, async ({ qa }) => {
  await runStep(qa, 'cohort blueprint override', async () => {
    requireConfirmed(LOCATORS.cohortBlueprintOverride);
  }, 'S2');
});

When(STEP.createCohort, async ({ qa }) => {
  await runStep(qa, 'create a cohort', async () => {
    qa.assertWritesAllowed();
    requireAll([LOCATORS.cohortCreate, LOCATORS.cohortNameField]);
    qa.trackNewEntity('cohort');
  }, 'S2');
});

When(STEP.addMember, async ({ qa }) => {
  await runStep(qa, 'add a test member', async () => {
    qa.assertWritesAllowed();
    requireConfirmed(LOCATORS.cohortAddMember);
    if (!process.env.QA_PREPROD_TEST_MEMBER_EMAIL) missingConfig(CONFIG_GAPS.testMember);
  }, 'S2');
});

When(STEP.assignJourney, async ({ qa }) => {
  await runStep(qa, 'assign a journey', async () => {
    qa.assertWritesAllowed();
    requireConfirmed(LOCATORS.cohortAssignJourney);
  }, 'S2');
});

When(STEP.publish, async ({ qa }) => {
  await runStep(qa, 'publish', async () => {
    qa.assertWritesAllowed();
    requireConfirmed(LOCATORS.publish);
  }, 'S1');
});

Then(STEP.publishDiff, async ({ qa }) => {
  await runStep(qa, 'publish diff', async () => {
    requireConfirmed(LOCATORS.publishDiff);
  }, 'S1');
});

Then(STEP.versionHistory, async ({ qa }) => {
  await runStep(qa, 'version history', async () => {
    requireConfirmed(LOCATORS.versionHistory);
  }, 'S1');
});

When(STEP.createNotification, async ({ qa }) => {
  await runStep(qa, 'create a notification item', async () => {
    qa.assertWritesAllowed();
    requireConfirmed(LOCATORS.notificationCreate);
    qa.trackNewEntity('notification');
  }, 'S2');
});

Then(STEP.notificationLogs, async ({ qa }) => {
  await runStep(qa, 'notification logs', async () => {
    requireConfirmed(LOCATORS.notificationLogs);
  }, 'S2');
});

Then(STEP.mediaLibrary, async ({ qa }) => {
  await runStep(qa, 'media library', async () => {
    requireConfirmed(LOCATORS.mediaLibrary);
  }, 'S3');
});

When(STEP.mediaSearch, async ({ qa }) => {
  await runStep(qa, 'search the media library', async () => {
    requireConfirmed(LOCATORS.mediaSearch);
    if (!process.env.QA_MEDIA_SEARCH) missingConfig(CONFIG_GAPS.mediaSearch);
  }, 'S3');
});

Then(STEP.simPersistRefresh, async ({ qa }) => {
  await runStep(qa, 'sim data persists after refresh', async () => {
    requireAll([LOCATORS.simStudioSurface, LOCATORS.simStudioField]);
  }, 'S2');
});

Then(STEP.simPersistSession, async ({ qa }) => {
  await runStep(qa, 'sim data persists after sign-out', async () => {
    requireAll([LOCATORS.simStudioSurface, LOCATORS.simStudioField, LOCATORS.signOut]);
  }, 'S2');
});

When(STEP.simPush, async ({ qa }) => {
  await runStep(qa, 'push the studio screen', async () => {
    qa.assertWritesAllowed();
    requireConfirmed(LOCATORS.simScreenPush);
  }, 'S2');
});

When(STEP.simExport, async ({ qa }) => {
  await runStep(qa, 'export studio sim data', async () => {
    requireConfirmed(LOCATORS.simExport);
  }, 'S2');
});

Then(STEP.simDashboard, async ({ qa }) => {
  await runStep(qa, 'studio dashboard values', async () => {
    requireConfirmed(LOCATORS.simDashboardValues);
  }, 'S2');
});

Then(STEP.noConsoleErrors, async ({ qa }) => {
  await runStep(qa, 'no console errors', async () => {
    if (qa.consoleErrors.length > 0) throw new Error(qa.consoleErrors.slice(0, 5).join(' | '));
  }, 'S2');
});

Then(STEP.no5xx, async ({ qa }) => {
  // Key-call list is unconfirmed (LOCATORS.keyCalls). Until the owner names it,
  // every 5xx from the application host fails this check. No endpoint is invented.
  const origin = qa.env.base_url.replace(/\/$/, '');
  const hits = qa.appFailures((hit) => hit.status >= 500 && hit.url.startsWith(origin));
  await runStep(qa, 'no 5xx responses from the application host', async () => {
    if (hits.length > 0) throw new Error(hits.join('; '));
  }, 'S1');
});
