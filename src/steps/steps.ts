import { expect } from '@playwright/test';
import { createBdd, type DataTable } from 'playwright-bdd';
import { performLogin } from '../auth/login-flow';
import { isSignedIn } from '../auth/signed-in';
import { STEP } from '../gherkin/catalogue';
import { test } from '../fixtures';
import { AppShellPage } from '../pages/app-shell.page';
import { CohortsPage } from '../pages/cohorts.page';
import { JourneysPage } from '../pages/journeys.page';
import { LoginPage } from '../pages/login.page';
import { isoDateFromToday } from '../runtime/dates';
import { hostnameOf } from '../guards/urls';
import { expectHidden, expectVisible, runStep } from './support';

const { Given, When, Then } = createBdd(test);

Given(STEP.envLoaded, async ({ qa }) => {
  await runStep(qa, 'ENV file is loaded', async () => {
    if (!qa.env.base_url) throw new Error('ENV file has no base_url');
  }, 'S1');
});

Given(STEP.guardsPass, async ({ qa }) => {
  await qa.assertClear();
});

Given(STEP.signedIn, async ({ page, qa }) => {
  await runStep(qa, 'signed in', async () => {
    const outcome = await performLogin(page, qa.env);
    qa.notes.push(outcome.reused ? 'auth: reused storageState' : 'auth: signed in');
  }, 'S1');
});

Given(STEP.onLoginPage, async ({ page, qa }) => {
  await runStep(qa, 'login page is open', async () => {
    await new LoginPage(page, qa.env).open();
  }, 'S1');
});

Given(STEP.openBaseUrlClean, async ({ page, qa }) => {
  await runStep(qa, 'base URL opens with no saved session', async () => {
    await page.context().clearCookies();
    await new LoginPage(page, qa.env).open();
  }, 'S1');
});

Given(STEP.onPage, async ({ page, qa }, name: string) => {
  await runStep(qa, `on the ${name} page`, async () => {
    await new AppShellPage(page, qa.env).openFromNav(name);
  });
});

Given(STEP.journeyExists, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `journey ${resolved} exists`, async () => {
    const created = await new JourneysPage(new AppShellPage(page, qa.env), qa.env).ensure(resolved);
    if (created === 'created') qa.trackCreated(resolved);
  });
});

Given(STEP.cohortExists, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `cohort ${resolved} exists`, async () => {
    const created = await new CohortsPage(new AppShellPage(page, qa.env), qa.env).ensure(resolved);
    if (created === 'created') qa.trackCreated(resolved);
  });
});

When(STEP.signInSso, async ({ page, qa }) => {
  await runStep(qa, 'Microsoft SSO sign-in', async () => {
    const outcome = await performLogin(page, qa.env, { ssoOnly: true });
    qa.notes.push(outcome.reused ? 'auth: reused storageState' : 'auth: Microsoft SSO');
  }, 'S1');
});

When(STEP.openHome, async ({ page, qa }) => {
  await runStep(qa, 'home page opens', async () => {
    await new AppShellPage(page, qa.env).gotoBase();
  });
});

When(STEP.openFromNav, async ({ page, qa }, pageName: string) => {
  await runStep(qa, `open ${pageName} from navigation`, async () => {
    await new AppShellPage(page, qa.env).openFromNav(pageName);
  });
});

When(STEP.typeSearch, async ({ page, qa }, text: string) => {
  await runStep(qa, 'search field accepts text', async () => {
    await new AppShellPage(page, qa.env).search(qa.interpolate(text));
  });
});

When(STEP.openUserMenu, async ({ page, qa }) => {
  await runStep(qa, 'user menu opens', async () => {
    await new AppShellPage(page, qa.env).openUserMenu();
  });
});

When(STEP.click, async ({ page, qa }, name: string) => {
  await runStep(qa, `click ${name}`, async () => {
    await new AppShellPage(page, qa.env).clickNamed(name);
    if (/^sign out$|^log out$|^logout$/i.test(name)) qa.invalidateSession();
  });
});

When(STEP.fill, async ({ page, qa }, label: string, value: string) => {
  const resolved = qa.interpolate(value);
  await runStep(qa, `fill ${label}`, async () => {
    await new AppShellPage(page, qa.env).fillLabeled(label, resolved);
  });
});

When(STEP.fillDate, async ({ page, qa }, label: string, days: number) => {
  await runStep(qa, `fill ${label}`, async () => {
    // TODO(user): the date widget format is unknown. We type ISO-8601.
    await new AppShellPage(page, qa.env).fillLabeled(label, isoDateFromToday(days));
  });
});

When(STEP.leaveEmpty, async ({ page, qa }, label: string) => {
  await runStep(qa, `leave ${label} empty`, async () => {
    await new AppShellPage(page, qa.env).fillLabeled(label, '');
  });
});

When(STEP.selectIn, async ({ page, qa }, option: string, field: string) => {
  const resolved = qa.interpolate(option);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `select ${resolved} in ${field}`, async () => {
    await new AppShellPage(page, qa.env).selectLabeled(field, resolved);
  });
});

When(STEP.openJourney, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `open journey ${resolved}`, async () => {
    await new JourneysPage(new AppShellPage(page, qa.env), qa.env).open(resolved);
  });
});

When(STEP.deleteJourney, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `delete journey ${resolved}`, async () => {
    await new JourneysPage(new AppShellPage(page, qa.env), qa.env).startDelete(resolved);
    qa.trackDeleted(resolved);
  });
});

When(STEP.confirmDeletion, async ({ page, qa }) => {
  await runStep(qa, 'confirm deletion', async () => {
    await new JourneysPage(new AppShellPage(page, qa.env), qa.env).confirmDeletion();
  });
});

When(STEP.openCohort, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `open cohort ${resolved}`, async () => {
    await new CohortsPage(new AppShellPage(page, qa.env), qa.env).open(resolved);
  });
});

When(STEP.openTab, async ({ page, qa }, name: string) => {
  await runStep(qa, `open the ${name} tab`, async () => {
    await new AppShellPage(page, qa.env).openTab(name);
  });
});

When(STEP.addParticipants, async ({ page, qa }, table: DataTable) => {
  const emails = table.hashes().map((row) => row.email ?? '').filter((email) => email.length > 0);
  await qa.enforcePrefix(emails);
  await runStep(qa, 'add participants', async () => {
    await new CohortsPage(new AppShellPage(page, qa.env), qa.env).addParticipants(emails);
  });
});

When(STEP.deleteCohort, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `delete cohort ${resolved}`, async () => {
    await new CohortsPage(new AppShellPage(page, qa.env), qa.env).startDelete(resolved);
    qa.trackDeleted(resolved);
  });
});

Then(STEP.pageTitle, async ({ page, qa }, title: string) => {
  await runStep(qa, `page title is ${title}`, async () => {
    await expect(page).toHaveTitle(title, { timeout: qa.env.timeouts_ms.assertion });
  }, 'S2');
});

Then(STEP.seeHeading, async ({ page, qa }, text: string) => {
  await expectVisible(qa, new AppShellPage(page, qa.env).heading(text), `heading ${text}`, 'S2');
});

Then(STEP.seePageHeading, async ({ page, qa }, text: string) => {
  await expectVisible(qa, new AppShellPage(page, qa.env).heading(text), `page heading ${text}`, 'S2');
});

Then(STEP.seeButton, async ({ page, qa }, name: string) => {
  await expectVisible(qa, new AppShellPage(page, qa.env).button(name), `button ${name}`);
});

Then(STEP.seePlaceholder, async ({ page, qa }, placeholder: string) => {
  await expectVisible(qa, page.getByPlaceholder(placeholder), `input placeholder ${placeholder}`);
});

Then(STEP.noConsoleErrors, async ({ qa }) => {
  await runStep(qa, 'no console errors', async () => {
    if (qa.consoleErrors.length > 0) throw new Error(qa.consoleErrors.slice(0, 5).join(' | '));
  }, 'S4');
});

Then(STEP.no5xx, async ({ qa }) => {
  const hits = qa.appFailures((hit) => hit.status >= 500 && hit.url.includes(qa.env.base_url.replace(/\/$/, '')));
  await runStep(qa, 'no 5xx responses', async () => {
    if (hits.length > 0) throw new Error(hits.join('; '));
  }, 'S2');
});

Then(STEP.no401or403, async ({ qa }) => {
  const hits = qa.appFailures((hit) => hit.status === 401 || hit.status === 403);
  await runStep(qa, 'no 401 or 403 responses', async () => {
    if (hits.length > 0) throw new Error(hits.join('; '));
  }, 'S1');
});

Then(STEP.redirectedToApp, async ({ page, qa }) => {
  await runStep(qa, 'back on the application host', async () => {
    const host = hostnameOf(page.url());
    const expected = hostnameOf(qa.env.base_url);
    if (!host || host !== expected) throw new Error(`host is ${host ?? 'unknown'}`);
  }, 'S1');
});

Then(STEP.seeSignedInMarker, async ({ page, qa }) => {
  await runStep(qa, 'signed-in marker is visible', async () => {
    if (!(await isSignedIn(page, qa.env))) throw new Error('signed-in marker was not detected');
  }, 'S1');
});

Then(STEP.notSeeSignedInMarker, async ({ page, qa }) => {
  await runStep(qa, 'signed-in marker is gone', async () => {
    if (await isSignedIn(page, qa.env)) throw new Error('still looks signed in');
  }, 'S2');
});

Then(STEP.mainLoads, async ({ page, qa }, seconds: number) => {
  await runStep(qa, `main content loads within ${seconds}s`, async () => {
    // TODO(user): confirm the main landmark. networkidle is best-effort after it is visible.
    await page.getByRole('main').waitFor({ state: 'visible', timeout: seconds * 1000 });
  }, 'S2');
});

Then(STEP.noErrorBanner, async ({ page, qa }) => {
  await runStep(qa, 'no error banner', async () => {
    const banner = new AppShellPage(page, qa.env).errorBanner();
    if (await banner.isVisible().catch(() => false)) {
      const text = (await banner.first().innerText()).trim();
      if (!/cookie|not now|dismiss/i.test(text)) throw new Error(text || 'error banner is visible');
    }
  }, 'S2');
});

Then(STEP.resultsLoad, async ({ page, qa }, seconds: number) => {
  await runStep(qa, `results load within ${seconds}s`, async () => {
    // TODO(user): confirm the results list role.
    await page.getByRole('main').waitFor({ state: 'visible', timeout: seconds * 1000 });
  }, 'S3');
});

Then(STEP.homeShowsLogin, async ({ page, qa }) => {
  await runStep(qa, 'home page shows the login page', async () => {
    await page.context().clearCookies();
    await new LoginPage(page, qa.env).open();
    await expect(new LoginPage(page, qa.env).heading()).toBeVisible({ timeout: qa.env.timeouts_ms.assertion });
  }, 'S2');
});

Then(STEP.success, async ({ page, qa }) => {
  await expectVisible(qa, new AppShellPage(page, qa.env).successMessage(), 'a success message');
});

Then(STEP.notSuccess, async ({ page, qa }) => {
  await expectHidden(qa, new AppShellPage(page, qa.env).successMessage(), 'no success message');
});

Then(STEP.validation, async ({ page, qa }, message: string) => {
  await expectVisible(qa, page.getByText(message, { exact: true }), `validation message ${message}`, 'S3');
});

Then(STEP.seeJourney, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await expectVisible(qa, new JourneysPage(new AppShellPage(page, qa.env), qa.env).row(resolved), `journey ${resolved} is listed`, 'S2');
});

Then(STEP.notSeeJourney, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await expectHidden(qa, new JourneysPage(new AppShellPage(page, qa.env), qa.env).row(resolved), `journey ${resolved} is absent`);
});

Then(STEP.seeCohort, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await expectVisible(qa, new CohortsPage(new AppShellPage(page, qa.env), qa.env).row(resolved), `cohort ${resolved} is listed`, 'S2');
});

Then(STEP.notSeeCohort, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await expectHidden(qa, new CohortsPage(new AppShellPage(page, qa.env), qa.env).row(resolved), `cohort ${resolved} is absent`);
});

Then(STEP.participantCount, async ({ page, qa }, count: number) => {
  await runStep(qa, `cohort shows ${count} participants`, async () => {
    await new CohortsPage(new AppShellPage(page, qa.env), qa.env).expectParticipantCount(count);
  }, 'S2');
});

Then(STEP.deleteJourneyIfExists, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `delete journey ${resolved} if it exists`, async () => {
    await new JourneysPage(new AppShellPage(page, qa.env), qa.env).deleteIfExists(resolved);
    qa.trackDeleted(resolved);
  });
});
