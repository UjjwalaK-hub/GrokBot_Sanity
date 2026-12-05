import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { performLogin } from '../auth/login-flow';
import { resolveRole } from '../auth/roles';
import type { RoleName } from '../config/types';
import { STEP } from '../gherkin/catalogue';
import { test } from '../fixtures';
import { AppChooserPage } from '../pages/app-chooser.page';
import { AppShellPage } from '../pages/app-shell.page';
import { BlueprintPage } from '../pages/blueprint.page';
import { CohortsPage } from '../pages/cohorts.page';
import { DashboardPage } from '../pages/dashboard.page';
import { JourneysPage } from '../pages/journeys.page';
import { LoginPage } from '../pages/login.page';
import { MediaPage } from '../pages/media.page';
import { NotificationsPage } from '../pages/notifications.page';
import { SidebarPage } from '../pages/sidebar.page';
import { StudioSimPage } from '../pages/studio-sim.page';
import { UsersPage } from '../pages/users.page';
import { expectHidden, expectVisible, runStep } from './support';

const { Given, When, Then } = createBdd(test);

function roleName(value: string): RoleName {
  return value.toLowerCase() === 'facilitator' ? 'facilitator' : 'admin';
}

Given(STEP.openLoginClean, async ({ page, qa }) => {
  await runStep(qa, 'login page opens with a clean session', async () => {
    await page.context().clearCookies();
    await new LoginPage(page, qa.env).open();
  }, 'S1');
});

When(STEP.signInAs, async ({ page, qa }, role: string) => {
  await runStep(qa, `sign in as ${role}`, async () => {
    const outcome = await performLogin(page, qa.env, { role: roleName(role) });
    qa.notes.push(`auth ${role}: ${outcome.reused ? 'reused storageState' : 'signed in'}`);
  }, 'S1');
});

When(STEP.signInInvalid, async ({ page, qa }, role: string) => {
  await runStep(qa, 'invalid password is rejected', async () => {
    const resolved = resolveRole(qa.env, roleName(role));
    const username = process.env[resolved.usernameEnv] || 'auto_smoke_invalid@bts.com';
    const login = new LoginPage(page, qa.env);
    await login.open();
    await login.signInWithEmail(username, 'invalid-password');
  }, 'S2');
});

When(STEP.chooseApp, async ({ page, qa }, name: string) => {
  await runStep(qa, `choose ${name}`, async () => {
    await new AppChooserPage(page, qa.env).choose(name);
  }, 'S1');
});

When(STEP.openSidebar, async ({ page, qa }, item: string) => {
  await runStep(qa, `open sidebar ${item}`, async () => {
    await new SidebarPage(page, qa.env).open(item);
  }, 'S2');
});

When(STEP.clearCookies, async ({ page, qa }) => {
  await runStep(qa, 'session cookies cleared', async () => {
    await page.context().clearCookies();
    qa.invalidateSession();
  }, 'S2');
});

When(STEP.searchUsers, async ({ page, qa }, query: string) => {
  await runStep(qa, 'search users', async () => {
    await new UsersPage(page, qa.env).search(query);
  });
});

When(STEP.openFirstUser, async ({ page, qa }) => {
  await runStep(qa, 'open the first user', async () => {
    await new UsersPage(page, qa.env).openFirst();
  });
});

When(STEP.addStage, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `add stage ${resolved}`, async () => {
    await new JourneysPage(new AppShellPage(page, qa.env), qa.env).addStage(resolved);
    qa.trackCreated(resolved, 'journey');
  });
});

When(STEP.addNode, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `add node ${resolved}`, async () => {
    await new JourneysPage(new AppShellPage(page, qa.env), qa.env).addNode(resolved);
  });
});

When(STEP.saveDraft, async ({ page, qa }) => {
  await runStep(qa, 'save draft', async () => {
    await new JourneysPage(new AppShellPage(page, qa.env), qa.env).saveDraft();
  }, 'S2');
});

When(STEP.reorderStages, async ({ page, qa }) => {
  await runStep(qa, 'reorder stages', async () => {
    await new JourneysPage(new AppShellPage(page, qa.env), qa.env).reorderStages();
  });
});

When(STEP.viewJourneyBlueprint, async ({ page, qa }) => {
  await runStep(qa, 'view journey blueprint', async () => {
    await new BlueprintPage(page, qa.env).viewJourney();
  });
});

When(STEP.applyRule, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `apply rule ${resolved}`, async () => {
    await new BlueprintPage(page, qa.env).applyNamed(resolved, 'rule');
    qa.trackCreated(resolved, 'blueprint');
  });
});

When(STEP.viewCohortBlueprint, async ({ page, qa }) => {
  await runStep(qa, 'view cohort blueprint', async () => {
    await new BlueprintPage(page, qa.env).viewCohort();
  });
});

When(STEP.applyOverride, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `apply override ${resolved}`, async () => {
    await new BlueprintPage(page, qa.env).applyNamed(resolved, 'override');
    qa.trackCreated(resolved, 'blueprint');
  });
});

When(STEP.assignJourney, async ({ page, qa }, journey: string, cohort: string) => {
  const journeyName = qa.interpolate(journey);
  const cohortName = qa.interpolate(cohort);
  await qa.enforcePrefix([journeyName, cohortName]);
  await runStep(qa, `assign ${journeyName}`, async () => {
    await new CohortsPage(new AppShellPage(page, qa.env), qa.env).assignJourney(journeyName, cohortName);
  }, 'S2');
});

When(STEP.publishJourney, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `publish ${resolved}`, async () => {
    await new JourneysPage(new AppShellPage(page, qa.env), qa.env).publish(resolved);
  }, 'S2');
});

When(STEP.createPlan, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `create plan ${resolved}`, async () => {
    await new NotificationsPage(page, qa.env).createPlan(resolved);
    qa.trackCreated(resolved, 'notification');
  });
});

When(STEP.addNoteItem, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `add notification item ${resolved}`, async () => {
    await new NotificationsPage(page, qa.env).addItem(resolved);
  });
});

When(STEP.leaveUnsent, async ({ page, qa }) => {
  await runStep(qa, 'notification stays unsent', async () => {
    await new NotificationsPage(page, qa.env).leaveUnsent();
  }, 'S1');
});

When(STEP.openNoteLogs, async ({ page, qa }) => {
  await runStep(qa, 'open notification logs', async () => {
    await new NotificationsPage(page, qa.env).openLogs();
  });
});

When(STEP.searchMedia, async ({ page, qa }, query: string) => {
  await runStep(qa, 'search media library', async () => {
    await new MediaPage(page, qa.env).search(qa.interpolate(query));
  });
});

When(STEP.openSim, async ({ page, qa }, name: string) => {
  const resolved = qa.interpolate(name);
  await qa.enforcePrefix([resolved]);
  await runStep(qa, `open Studio sim ${resolved}`, async () => {
    await new StudioSimPage(page, qa.env).open(resolved);
    qa.trackCreated(resolved, 'sim');
  });
});

When(STEP.refreshPage, async ({ page, qa }) => {
  await runStep(qa, 'refresh', async () => {
    await page.reload({ waitUntil: 'domcontentloaded' });
  });
});

When(STEP.pushScreen, async ({ page, qa }) => {
  await runStep(qa, 'push screen to the test participant', async () => {
    await new StudioSimPage(page, qa.env).pushScreen();
  }, 'S2');
});

When(STEP.exportSim, async ({ page, qa }) => {
  await runStep(qa, 'export Studio sim data', async () => {
    await new StudioSimPage(page, qa.env).exportData();
  });
});

Then(STEP.seeCard, async ({ page, qa }, name: string) => {
  await expectVisible(qa, new LoginPage(page, qa.env).card(name), `card ${name}`, 'S1');
});

Then(STEP.seePassword, async ({ page, qa }) => {
  await expectVisible(qa, new LoginPage(page, qa.env).passwordField(), 'password field', 'S1');
});

Then(STEP.invalidLogin, async ({ page, qa }) => {
  await runStep(qa, 'invalid login error is visible', async () => {
    const error = page.getByRole('alert').or(page.getByText(/incorrect|invalid|try again/i));
    await expect(error.first()).toBeVisible({ timeout: qa.env.timeouts_ms.assertion });
  }, 'S2');
});

Then(STEP.seeChooser, async ({ page, qa }) => {
  await expectVisible(qa, new AppChooserPage(page, qa.env).chooser(), 'app chooser', 'S1');
});

Then(STEP.dashboardCards, async ({ page, qa }) => {
  await runStep(qa, 'dashboard cards are visible', async () => {
    await new DashboardPage(page, qa.env).waitForCards();
  }, 'S2');
});

Then(STEP.notSeeSidebar, async ({ page, qa }, item: string) => {
  await expectHidden(qa, new SidebarPage(page, qa.env).item(item), `sidebar item ${item} is hidden`);
});

Then(STEP.noOrLogic, async ({ page, qa }) => {
  await expectHidden(qa, new BlueprintPage(page, qa.env).orLogic(), 'OR logic is not offered');
});

Then(STEP.noHideShow, async ({ page, qa }) => {
  await expectHidden(qa, new BlueprintPage(page, qa.env).hideShow(), 'Hide/Show is not offered');
});

Then(STEP.seePublishDiff, async ({ page, qa }) => {
  await expectVisible(qa, new JourneysPage(new AppShellPage(page, qa.env), qa.env).publishDiff(), 'publish diff', 'S2');
});

Then(STEP.seePublishHistory, async ({ page, qa }) => {
  await expectVisible(qa, new JourneysPage(new AppShellPage(page, qa.env), qa.env).publishHistory(), 'publish history', 'S2');
});

Then(STEP.stillSeeText, async ({ page, qa }, text: string) => {
  const resolved = qa.interpolate(text);
  await expectVisible(qa, page.getByText(resolved, { exact: false }), `text ${resolved} remains`, 'S2');
});

Then(STEP.simDashboard, async ({ page, qa }) => {
  await expectVisible(qa, new StudioSimPage(page, qa.env).dashboardValues(), 'Studio sim dashboard values', 'S2');
});
