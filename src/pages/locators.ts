import type { Page } from '@playwright/test';
import { QaBlockedError } from '../runtime/errors';

/**
 * BTS Studio controls. Confirmed ones are role, test id, or label only.
 * A step that needs an unconfirmed control stops as BLOCKED. It does not guess a label.
 * Values confirmed on https://admintest.bts-studio.com on 2026-12-06 are marked confirmed.
 * Production was not confirmed. Prod still has no login path, so a prod run stays blocked.
 */
export type AriaRole = 'button' | 'link' | 'heading' | 'textbox' | 'tab' | 'navigation' | 'menuitem' | 'list';

export type LocatorToken =
  | { state: 'unconfirmed'; token: string }
  | { state: 'confirmed'; by: 'role'; role: AriaRole; name: string; exact?: boolean; level?: number }
  | { state: 'confirmed'; by: 'testid'; testId: string }
  | { state: 'confirmed'; by: 'label'; name: string; exact?: boolean };

export type ConfirmedLocator = Exclude<LocatorToken, { state: 'unconfirmed' }>;

function pending(description: string): LocatorToken {
  return { state: 'unconfirmed', token: `TODO_CONFIRM_LOCATOR: ${description}` };
}

function role(roleName: AriaRole, name: string, options?: { exact?: boolean; level?: number }): LocatorToken {
  const exact = options?.exact !== false;
  if (options?.level === undefined) return { state: 'confirmed', by: 'role', role: roleName, name, exact };
  return { state: 'confirmed', by: 'role', role: roleName, name, exact, level: options.level };
}

function label(name: string): LocatorToken {
  return { state: 'confirmed', by: 'label', name, exact: true };
}

/** Paths confirmed on pre-prod. The Facilitator app landing route is still a placeholder. */
export const ROUTES = {
  login: '/login',
  adminHome: '/',
  library: '/media',
  openFacilitator: '/open-facilitator',
} as const;

/** Confirmed sentences that are not controls. Checked with exact text, not a guessed selector. */
export const CONFIRMED_COPY = {
  appChooserPrompt: 'You have access to more than one experience. Pick where you want to go.',
  administrationSubtitle: 'Manage users & settings',
  librarySubtitle: 'Create & curate shared assets',
  facilitatorSubtitle: 'Manage live sessions',
} as const;

export const LOCATORS = {
  loginHeading: role('heading', 'Sign in to your account'),
  loginEmail: label('Email address'),
  loginPassword: label('Password'),
  loginSubmit: role('button', 'Sign in'),
  loginMicrosoft: role('button', 'Sign in with Microsoft'),
  signedInMarker: role('button', 'User menu'),
  appChooserHeading: role('heading', 'Choose your app'),
  appChooserAdmin: role('button', 'Admin portal'),
  appChooserFacilitator: role('button', 'Facilitator app'),
  appChooserDashboard: role('button', 'Dashboard app'),
  landingFacilitator: pending('landing route after the Facilitator app chooser selection'),
  notifications: role('button', 'Notifications'),
  openApps: role('button', 'Open apps'),
  dashboard: role('heading', 'Clients', { level: 2 }),
  newClient: role('button', 'New client'),
  recentActivity: role('list', 'Recent activity'),
  homeAdministration: role('heading', 'Administration'),
  homeAdminShortcut: role('link', 'Admin'),
  homeUsersShortcut: role('link', 'Users'),
  homeProfileShortcut: role('link', 'Profile'),
  homeAgentGarden: role('link', 'Agent Garden'),
  homeLibrary: role('link', 'Library', { exact: false }),
  homeFacilitator: role('link', 'Facilitator', { exact: false }),
  libraryDestination: pending('page content after the Library card (/media)'),
  facilitatorDestination: pending('page content after the Facilitator home link (/open-facilitator)'),
  administrationDestination: pending('page content after an Administration shortcut (Admin, Users, Profile, or Agent Garden)'),
  signOut: role('button', 'Sign out'),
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
  | { method: 'getByRole'; role: AriaRole; name: string; exact: boolean; level?: number }
  | { method: 'getByTestId'; testId: string }
  | { method: 'getByLabel'; name: string; exact: boolean };

/** The only locator calls the suite will make once a control is confirmed. Names match exactly unless a card title includes its subtitle. */
export function describeLocator(spec: ConfirmedLocator): LocatorCall {
  if (spec.by === 'role') {
    const exact = spec.exact !== false;
    if (spec.level === undefined) return { method: 'getByRole', role: spec.role, name: spec.name, exact };
    return { method: 'getByRole', role: spec.role, name: spec.name, exact, level: spec.level };
  }
  if (spec.by === 'testid') return { method: 'getByTestId', testId: spec.testId };
  return { method: 'getByLabel', name: spec.name, exact: spec.exact !== false };
}

export function locatorFor(page: Page, spec: LocatorToken) {
  const confirmed = requireConfirmed(spec);
  const call = describeLocator(confirmed);
  if (call.method === 'getByRole') {
    if (call.level === undefined) return page.getByRole(call.role, { name: call.name, exact: call.exact });
    return page.getByRole('heading', { name: call.name, exact: call.exact, level: call.level });
  }
  if (call.method === 'getByTestId') return page.getByTestId(call.testId);
  return page.getByLabel(call.name, { exact: call.exact });
}

export const LOGIN_CONTROL_TOKENS = [
  LOCATORS.loginHeading,
  LOCATORS.loginEmail,
  LOCATORS.loginPassword,
  LOCATORS.loginSubmit,
  LOCATORS.loginMicrosoft,
  LOCATORS.signedInMarker,
  LOCATORS.appChooserHeading,
  LOCATORS.appChooserAdmin,
  LOCATORS.appChooserFacilitator,
] as const;

export function loginControlsConfirmed(): boolean {
  return LOGIN_CONTROL_TOKENS.every((spec) => spec.state === 'confirmed');
}
