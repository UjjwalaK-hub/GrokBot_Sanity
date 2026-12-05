import type { Page } from '@playwright/test';
import { QaBlockedError } from '../runtime/errors';

/**
 * Every BTS Studio control the owner has not confirmed.
 * A step that needs one of these stops as BLOCKED. It does not guess a label.
 * Confirmed locators, when the owner supplies them, may only be role, test id, or label.
 */
export type AriaRole = 'button' | 'link' | 'heading' | 'textbox' | 'tab' | 'navigation' | 'menuitem';

export type LocatorToken =
  | { state: 'unconfirmed'; token: string }
  | { state: 'confirmed'; by: 'role'; role: AriaRole; name: string }
  | { state: 'confirmed'; by: 'testid'; testId: string }
  | { state: 'confirmed'; by: 'label'; name: string };

export type ConfirmedLocator = Exclude<LocatorToken, { state: 'unconfirmed' }>;

function pending(description: string): LocatorToken {
  return { state: 'unconfirmed', token: `TODO_CONFIRM_LOCATOR: ${description}` };
}

export const LOCATORS = {
  loginHeading: pending('login page heading'),
  loginEmail: pending('email field on the login page'),
  loginPassword: pending('password field on the login page'),
  loginSubmit: pending('email/password submit control'),
  loginMicrosoft: pending('Microsoft SSO control'),
  signedInMarker: pending('signed-in marker visible only after login'),
  landingRoute: pending('post-login landing route'),
  appChooserAdmin: pending('app chooser option that routes the Admin role'),
  appChooserFacilitator: pending('app chooser option that routes the Facilitator role'),
  landingAdmin: pending('landing route after the Admin app chooser selection'),
  landingFacilitator: pending('landing route after the Facilitator app chooser selection'),
  dashboard: pending('dashboard landmark after sign-in'),
  sidebarCommunication: pending('main sidebar item for Communication'),
  sidebarMediaManager: pending('main sidebar item for Media Manager'),
  sidebarRest: pending('the other main sidebar items besides Communication and Media Manager'),
  signOut: pending('sign-out control'),
  sessionExpiry: pending('how a session expires'),
  invalidLoginError: pending('message shown for an invalid password'),
  adminOnlyArea: pending('admin-only area used for the role check'),
  userList: pending('user management list'),
  userSearch: pending('user management search field'),
  userRow: pending('a user row in user management'),
  cohortList: pending('cohort list'),
  cohortArchivedTab: pending('archived cohorts tab'),
  journeyCreate: pending('control that creates a journey'),
  journeyNameField: pending('journey name field'),
  journeyStageAdd: pending('control that adds a journey stage'),
  journeyNodeAdd: pending('control that adds a journey node or content'),
  journeySaveDraft: pending('control that saves a journey draft'),
  journeyReorder: pending('control that reorders journey content'),
  blueprintOr: pending('OR-logic control on the journey blueprint (V1 must not show one)'),
  blueprintHideShow: pending('Hide/Show action on the journey blueprint (V1 must not show one)'),
  blueprintStaticDates: pending('static dates on the journey blueprint (V1 must not show them)'),
  cohortBlueprintOverride: pending('cohort blueprint override control'),
  cohortCreate: pending('control that creates a cohort'),
  cohortNameField: pending('cohort name field'),
  cohortAddMember: pending('control that adds a cohort member'),
  cohortAssignJourney: pending('control that assigns a journey to a cohort'),
  publish: pending('control that publishes a journey'),
  publishDiff: pending('publish diff view'),
  versionHistory: pending('version history entry for a publish'),
  notificationCreate: pending('control that creates a notification plan or item'),
  notificationLogs: pending('notification log view'),
  mediaLibrary: pending('media library'),
  mediaSearch: pending('media library search field'),
  simStudioSurface: pending('Studio-side surface of a Lovable-built sim'),
  simStudioField: pending('Studio-side sim field whose value should persist'),
  simScreenPush: pending('Studio control that pushes the current screen to the participant'),
  simExport: pending('Studio control that exports sim data'),
  simDashboardValues: pending('Studio dashboard values fed by the sim'),
  prodClientMarker: pending('URL path fragment that identifies the designated prod test client'),
  archiveOrDelete: pending('control that archives or deletes a record named with the data prefix'),
  keyCalls: pending('which network calls are the key calls for the smoke health check'),
  prodLoginPath: pending('prod login path'),
} as const;

/** Values the owner must supply. These are not UI labels. */
export const CONFIG_GAPS = {
  userSearch: 'TODO_CONFIRM_CONFIG: QA_USER_SEARCH (text used to search user management)',
  mediaSearch: 'TODO_CONFIRM_CONFIG: QA_MEDIA_SEARCH (text used to search the media library)',
  testMember: 'TODO_CONFIRM_CONFIG: QA_PREPROD_TEST_MEMBER_EMAIL (mailbox for the cohort member; never a real user)',
  prodClient: 'TODO_CONFIRM_CONFIG: QA_PROD_TEST_CLIENT (designated prod test client; required before any prod write)',
  prodCohort: 'TODO_CONFIRM_CONFIG: QA_PROD_TEST_COHORT (designated prod test cohort; required before any prod write)',
} as const;

export function locatorToken(spec: LocatorToken): string | null {
  return spec.state === 'unconfirmed' ? spec.token : null;
}

export function isUnconfirmed(value: string): boolean {
  return value.startsWith('TODO_CONFIRM_LOCATOR:') || value.startsWith('TODO_CONFIRM_CONFIG:');
}

export function requireConfirmed(spec: LocatorToken): ConfirmedLocator {
  if (spec.state === 'unconfirmed') {
    throw new QaBlockedError({
      status: 'BLOCKED',
      reasonCode: 'UNCONFIRMED-LOCATOR',
      severity: 'S2',
      message: spec.token,
      expected: 'a confirmed role, test id, or label',
      actual: spec.token,
      stopRun: false,
    });
  }
  return spec;
}

export function requireAll(specs: readonly LocatorToken[]): void {
  const missing = specs.filter((spec) => spec.state === 'unconfirmed').map((spec) => spec.token);
  if (missing.length === 0) return;
  throw new QaBlockedError({
    status: 'BLOCKED',
    reasonCode: 'UNCONFIRMED-LOCATOR',
    severity: 'S2',
    message: missing.join(' | '),
    expected: 'confirmed role, test id, or label locators',
    actual: missing.join(' | '),
    stopRun: false,
  });
}

export type LocatorCall =
  | { method: 'getByRole'; role: AriaRole; name: string }
  | { method: 'getByTestId'; testId: string }
  | { method: 'getByLabel'; name: string };

/** The only locator calls the suite will make once a control is confirmed. */
export function describeLocator(spec: ConfirmedLocator): LocatorCall {
  if (spec.by === 'role') return { method: 'getByRole', role: spec.role, name: spec.name };
  if (spec.by === 'testid') return { method: 'getByTestId', testId: spec.testId };
  return { method: 'getByLabel', name: spec.name };
}

export function locatorFor(page: Page, spec: LocatorToken) {
  const confirmed = requireConfirmed(spec);
  const call = describeLocator(confirmed);
  if (call.method === 'getByRole') return page.getByRole(call.role, { name: call.name });
  if (call.method === 'getByTestId') return page.getByTestId(call.testId);
  return page.getByLabel(call.name);
}

export const LOGIN_CONTROL_TOKENS = [
  LOCATORS.loginHeading,
  LOCATORS.loginEmail,
  LOCATORS.loginPassword,
  LOCATORS.loginSubmit,
  LOCATORS.loginMicrosoft,
  LOCATORS.signedInMarker,
  LOCATORS.landingRoute,
] as const;

export function loginControlsConfirmed(): boolean {
  return LOGIN_CONTROL_TOKENS.every((spec) => spec.state === 'confirmed');
}
