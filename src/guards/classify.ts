import type { StepKind } from '../gherkin/parse';

export type ActionClass = 'safe' | 'destructive' | 'doubt';

const DESTRUCTIVE_WORDS = [
  'create',
  'add',
  'new',
  'save',
  'update',
  'edit',
  'apply',
  'delete',
  'remove',
  'archive',
  'restore',
  'submit',
  'publish',
  'unpublish',
  'launch',
  'invite',
  'share',
  'send',
  'email',
  'notify',
  'import',
  'upload',
  'export-to-external',
  'approve',
  'reject',
  'assign',
  'unassign',
  'enrol',
  'enroll',
  'reset',
  'deactivate',
  'activate',
  'duplicate',
  'clone',
  'move',
  'rename',
  'merge',
  'sync',
  'confirm',
];

const SAFE_BUTTONS = new Set([
  'view',
  'open',
  'back',
  'cancel',
  'close',
  'sign in',
  'sign out',
  'log out',
  'logout',
  'sign in with microsoft',
  'next',
]);

const destructivePattern = new RegExp(`\\b(${DESTRUCTIVE_WORDS.join('|')})\\b`, 'i');

/**
 * Classify a step for G6. On production, both `destructive` and `doubt` block.
 * Assertions are not clicks. "Sign in" / "Sign out" / navigation / search are safe.
 */
const SAFE_STARTS = [
  'i open the confirmed login url',
  'i sign in as the ',
  'i sign out',
  'i search user management',
  'i search the media library',
  'i open a user from user management',
  'i export the studio sim data',
];

const DESTRUCTIVE_STARTS = [
  'i create a journey',
  'i add a stage',
  'i add a node',
  'i save the journey',
  'i reorder the journey',
  'i create a cohort',
  'i add a test member',
  'i assign the journey',
  'i publish the journey',
  'i create a notification',
  'i push the current studio screen',
];

/** A send or invite of a notification is refused in every environment. */
export function isRealNotificationSend(text: string): boolean {
  const normalized = text.trim().toLowerCase();
  return /\b(send|invite)\b/.test(normalized) && /\b(notification|email|users)\b/.test(normalized);
}

export function classifyStep(kind: StepKind, text: string): ActionClass {
  const normalized = text.trim().toLowerCase();

  if (SAFE_STARTS.some((start) => normalized.startsWith(start))) return 'safe';
  if (DESTRUCTIVE_STARTS.some((start) => normalized.startsWith(start))) return 'destructive';
  if (isRealNotificationSend(normalized)) return 'destructive';

  if (/^i delete\b/.test(normalized) || /^i confirm the deletion\b/.test(normalized)) return 'destructive';
  if (/^a (journey|cohort|user|participant)s? named ".+" exists$/.test(normalized)) return 'destructive';

  if (isAssertion(normalized)) return 'safe';
  if (isSafeNavigation(normalized)) return 'safe';

  const click = /^i click "([^"]+)"$/.exec(normalized);
  if (click) {
    const name = click[1] ?? '';
    if (SAFE_BUTTONS.has(name)) return 'safe';
    if (destructivePattern.test(name)) return 'destructive';
    return 'doubt';
  }

  if (
    /^i fill\b/.test(normalized) ||
    /^i leave\b/.test(normalized) ||
    /^i select\b/.test(normalized) ||
    /^i add the participants\b/.test(normalized)
  ) {
    return 'destructive';
  }

  if (destructivePattern.test(normalized)) return 'destructive';
  if (kind === 'when') return 'doubt';
  return 'safe';
}

function isAssertion(text: string): boolean {
  return (
    text.startsWith('the ') ||
    text.startsWith('there ') ||
    text.startsWith('an ') ||
    text.startsWith('a ') ||
    text.startsWith('each ') ||
    text.startsWith('studio ') ||
    text.startsWith('user management should') ||
    text.startsWith('i should ') ||
    text.startsWith('opening the home page again should')
  );
}

function isSafeNavigation(text: string): boolean {
  return (
    text === 'the target environment is loaded from the env file' ||
    text === 'all qa guards pass for the current environment' ||
    text === 'i am signed in' ||
    text === 'i am on the login page' ||
    text === 'i open the home page' ||
    text === 'i open the user menu' ||
    /^i open the base url\b/.test(text) ||
    /^i sign in\b/.test(text) ||
    /^i sign out\b/.test(text) ||
    /^i am on the ".+" page$/.test(text) ||
    /^i open ".+" from the main navigation$/.test(text) ||
    /^i open the ".+" tab$/.test(text) ||
    /^i type ".+" into the search field$/.test(text)
  );
}

export function buttonName(text: string): string | null {
  const match = /^I click "([^"]+)"$/i.exec(text.trim());
  return match?.[1] ?? null;
}
