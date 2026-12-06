import type { EnvConfig, SuiteMode } from '../config/types';
import { resolveCredentialNames } from '../auth/credentials';
import { confirmedLoginUrl } from '../pages/login.page';
import { isUnconfirmed } from '../pages/locators';
import type { ParsedStep, StepKind } from '../gherkin/parse';
import { classifyStep } from './classify';
import { hasTestDataPrefix, includesRunId, recordMentions } from './records';
import { scanHubForSecrets } from './secrets';
import { guard, type GuardResult } from './types';
import {
  containsPlaceholder,
  hostIsAllowed,
  hostnameOf,
  isForeignAppHost,
  isHttpUrl,
  sameBaseUrl,
  urlPath,
} from './urls';

const AUTH_PATH = /\/(login|signin|sign-in|logout|signout|sign-out|auth|oauth|saml|callback|account|session)(\/|$|\?)/i;

export function guardG1(requested: string, loaded: EnvConfig | null, loadError: string | null): GuardResult {
  if (requested !== 'preprod' && requested !== 'prod') {
    return block('G1', 'PRE-RUN', 'run', true, `Unknown env "${requested}". Expected preprod or prod.`);
  }
  if (!loaded) {
    return block('G1', 'PRE-RUN', 'run', true, loadError ?? `Could not load ENV-${requested.toUpperCase()}.yaml`);
  }
  if (loaded.env_id !== requested) {
    return block('G1', 'PRE-RUN', 'run', true, `env_id ${loaded.env_id} does not match requested ${requested}`);
  }
  return pass('G1', 'PRE-RUN', `Loaded ${loaded.env_id} (${loaded.display_name})`);
}

export interface G2Suite {
  id: string;
  mode: SuiteMode;
  envAllow: string[];
  tags: string[];
}

export function guardG2EnvFlags(env: EnvConfig): GuardResult {
  if (env.env_id !== 'prod') {
    return pass('G2', 'PRE-RUN', 'Not production; writes are governed by the preprod ENV flags');
  }
  if (env.safety.prod_writes_allowed) {
    return pass('G2', 'PRE-RUN', 'Production writes are limited to the designated test client and cohort');
  }
  if (env.read_only !== true || env.allow_destructive_actions !== false) {
    return block(
      'G2',
      'PRE-RUN',
      'run',
      true,
      'Production ENV must set read_only: true and allow_destructive_actions: false',
    );
  }
  return pass('G2', 'PRE-RUN', 'Production ENV flags are read-only');
}

/** Suite-level G2. Call only for a suite that is about to run on this env. */
export function guardG2Suite(env: EnvConfig, suite: G2Suite): GuardResult {
  if (env.env_id !== 'prod') {
    if (suite.mode === 'writes-data' && suite.envAllow.map((item) => item.toLowerCase()).includes('prod')) {
      return warn('W1', 'PRE-SUITE', `${suite.id} is writes-data but env_allow lists prod; prod will be refused`);
    }
    return pass('G2', 'PRE-SUITE', `${suite.id} is not running on production`, suite.id);
  }
  if (env.safety.prod_writes_allowed) {
    const writesRequested = suite.mode === 'writes-data' || suite.tags.map((tag) => tag.toLowerCase()).includes('@writes-data');
    if (!writesRequested) return pass('G2', 'PRE-SUITE', `${suite.id} is read-only`, suite.id);
    const ready = env.prod_writes.client.length > 0 && env.prod_writes.cohort.length > 0 && !isUnconfirmed(env.prod_writes.request_marker);
    if (!ready) {
      return block(
        'G2',
        'PRE-SUITE',
        'suite',
        false,
        `${suite.id} cannot write on prod until the designated test client, cohort, and request marker are confirmed`,
        'S1',
        suite.id,
      );
    }
    return pass('G2', 'PRE-SUITE', `${suite.id} may write only inside the designated prod test client`, suite.id);
  }
  const tags = suite.tags.map((tag) => tag.toLowerCase());
  const writes = suite.mode === 'writes-data' || tags.includes('@writes-data');
  const preprodOnly = tags.includes('@preprod');
  const prodSafe = tags.includes('@prod-safe');
  const allowed = suite.envAllow.map((item) => item.toLowerCase()).includes('prod');
  if (!allowed || writes || preprodOnly || !prodSafe || suite.mode !== 'read-only') {
    const why = [
      !allowed ? 'prod is not in env_allow' : '',
      writes ? 'mode or tag is writes-data' : '',
      preprodOnly ? 'tagged @preprod' : '',
      !prodSafe ? 'missing @prod-safe' : '',
      suite.mode !== 'read-only' ? `mode is ${suite.mode}` : '',
    ]
      .filter(Boolean)
      .join('; ');
    return block('G2', 'PRE-SUITE', 'suite', true, `${suite.id} cannot run on production (${why})`, 'S1', suite.id);
  }
  return pass('G2', 'PRE-SUITE', `${suite.id} is read-only and prod-safe`, suite.id);
}

export function guardG3Base(env: EnvConfig, other: EnvConfig | null): GuardResult {
  if (containsPlaceholder(env.base_url)) {
    return block(
      'G3',
      'PRE-RUN',
      'run',
      true,
      `base_url is still a placeholder (${env.base_url}). Set it before any ${env.env_id} run.`,
    );
  }
  const baseHost = hostnameOf(env.base_url);
  if (!baseHost) {
    return block('G3', 'PRE-RUN', 'run', true, `base_url is not a URL: ${env.base_url}`);
  }
  const placeholderHost = env.allowed_hosts.find((host) => containsPlaceholder(host));
  if (placeholderHost) {
    return block(
      'G3',
      'PRE-RUN',
      'run',
      true,
      `allowed_hosts contains a placeholder (${placeholderHost}). Refusing ${env.env_id} until it is a real host.`,
    );
  }
  if (!hostIsAllowed(baseHost, env)) {
    return block('G3', 'PRE-RUN', 'run', true, `base_url host ${baseHost} is not in allowed_hosts`);
  }
  if (isForeignAppHost(baseHost, other)) {
    return block('G3', 'PRE-RUN', 'run', true, `base_url host ${baseHost} belongs to the other environment`);
  }
  return pass('G3', 'PRE-RUN', `base_url host ${baseHost} is allowed`);
}

export interface NavigationCheck {
  url: string;
  isFirstDocument: boolean;
  resourceType: 'document' | 'other';
}

export function guardG3Navigation(env: EnvConfig, other: EnvConfig | null, nav: NavigationCheck): GuardResult {
  if (!isHttpUrl(nav.url)) {
    return pass('G3', 'ON-URL-CHANGE', 'Ignored non-http URL');
  }
  if (containsPlaceholder(nav.url)) {
    return block('G3', 'ON-URL-CHANGE', 'run', true, `Refusing placeholder URL ${nav.url}`);
  }
  const host = hostnameOf(nav.url);
  if (!host) return block('G3', 'ON-URL-CHANGE', 'step', env.env_id === 'prod', `Unparseable URL`, 'S2');
  if (nav.resourceType === 'document' && nav.isFirstDocument && !firstUrlAllowed(env, nav.url)) {
    return block(
      'G3',
      'ON-URL-CHANGE',
      'run',
      true,
      `First URL must be the ENV base_url (${env.base_url}) or its confirmed login URL, got ${nav.url}`,
    );
  }
  if (!hostIsAllowed(host, env)) {
    const stop = env.env_id === 'prod';
    return block(
      'G3',
      'ON-URL-CHANGE',
      stop ? 'run' : 'step',
      stop,
      `Host ${host} is not in allowed_hosts`,
      stop ? 'S1' : 'S2',
    );
  }
  if (isForeignAppHost(host, other)) {
    return block('G3', 'ON-URL-CHANGE', 'run', true, `Host ${host} is the other environment's application host`);
  }
  return pass('G3', 'ON-URL-CHANGE', `Host ${host} allowed`);
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function guardProdWrite(env: EnvConfig, method: string, url: string): GuardResult | null {
  const prodLike = env.env_id === 'prod' || env.read_only || !env.allow_destructive_actions;
  if (!prodLike) return null;
  if (!WRITE_METHODS.has(method.toUpperCase())) return null;
  if (!isHttpUrl(url)) return null;
  const host = hostnameOf(url);
  const appHost = hostnameOf(env.base_url);
  if (!host || !appHost || host !== appHost) return null;
  if (AUTH_PATH.test(urlPath(url))) return null;
  const marker = env.prod_writes?.request_marker ?? '';
  if (env.safety?.prod_writes_allowed && marker.length > 0 && !isUnconfirmed(marker) && url.includes(marker)) {
    return null;
  }
  return block(
    'G6',
    'ON-URL-CHANGE',
    'run',
    true,
    `Blocked ${method.toUpperCase()} ${urlPath(url)} on production (only sign-in and sign-out posts are allowed)`,
  );
}

export function guardG4Names(env: EnvConfig, other: EnvConfig | null): GuardResult {
  const prefix = env.env_id === 'prod' ? 'QA_PROD_' : 'QA_PREPROD_';
  const user = env.auth.username_env;
  const passwordEnv = env.auth.password_env;
  const roles = env.auth.roles ?? [];
  for (const role of roles) {
    if (!role.username_env.startsWith(prefix) || !role.password_env.startsWith(prefix)) {
      return block('G4', 'PRE-RUN', 'run', true, `Role ${role.id} credential names must start with ${prefix}`);
    }
    if (!role.storage_state_path.includes(env.env_id) || !role.storage_state_path.includes(role.id)) {
      return block('G4', 'PRE-RUN', 'run', true, `Role ${role.id} storage state must be env- and role-specific`);
    }
    if (other?.auth.roles?.some((item) => item.username_env === role.username_env || item.password_env === role.password_env)) {
      return block('G4', 'PRE-RUN', 'run', true, `Role ${role.id} must not share credential names with the other environment`);
    }
  }
  if (!user.startsWith(prefix) || !passwordEnv.startsWith(prefix)) {
    return block(
      'G4',
      'PRE-RUN',
      'run',
      true,
      `Credential env var names must start with ${prefix} (got ${user}, ${passwordEnv})`,
    );
  }
  if (other && (user === other.auth.username_env || passwordEnv === other.auth.password_env)) {
    return block('G4', 'PRE-RUN', 'run', true, 'Preprod and prod must not share credential env var names');
  }
  if (!env.auth.storage_state_path.includes(env.env_id)) {
    return block(
      'G4',
      'PRE-RUN',
      'run',
      true,
      `storage_state_path must be env-specific, got ${env.auth.storage_state_path}`,
    );
  }
  return pass('G4', 'PRE-RUN', `Credential names use ${prefix} and storage is ${env.auth.storage_state_path}`);
}

export function guardG5(input: {
  id: string;
  registered: boolean;
  enabled: boolean;
  envAllowed: boolean;
  fileExists: boolean;
  tagMatches: boolean;
  duplicateId: boolean;
}): GuardResult {
  if (!input.registered || input.duplicateId) {
    return block('G5', 'PRE-SUITE', 'suite', false, `${input.id} is not registered exactly once`, 'S1', input.id);
  }
  if (!input.fileExists) {
    return block('G5', 'PRE-SUITE', 'suite', false, `${input.id} feature file is missing`, 'S1', input.id);
  }
  if (!input.tagMatches) {
    return block('G5', 'PRE-SUITE', 'suite', false, `${input.id} feature tag @${input.id} does not match the registry`, 'S1', input.id);
  }
  if (!input.enabled) {
    return skip('G5', `${input.id} is disabled in the registry`, input.id);
  }
  if (!input.envAllowed) {
    return skip('G5', `${input.id} is not allowed on this environment`, input.id);
  }
  return pass('G5', 'PRE-SUITE', `${input.id} is registered, enabled, and allowed`, input.id);
}

export function guardG6(env: EnvConfig, kind: StepKind, text: string, suiteId?: string): GuardResult {
  const prodLike = env.env_id === 'prod' || env.read_only || !env.allow_destructive_actions;
  const action = classifyStep(kind, text);
  if (!prodLike || action === 'safe') {
    return pass('G6', 'PRE-STEP', `Step allowed (${action})`, suiteId, text);
  }
  const word = action === 'doubt' ? 'not clearly read-only' : 'classified destructive';
  return block(
    'G6',
    'PRE-STEP',
    'run',
    true,
    `On production, "${text}" is ${word}. Not clicking.`,
    'S1',
    suiteId,
    text,
  );
}

export function guardG7(env: EnvConfig, step: Pick<ParsedStep, 'text' | 'table'>, suiteId?: string): GuardResult {
  if (env.env_id !== 'preprod' || env.read_only) {
    return pass('G7', 'PRE-STEP', 'Prefix check does not apply', suiteId, step.text);
  }
  const mentions = recordMentions(step);
  const prefix = env.test_data.prefix;
  const missing = mentions.filter((mention) => !hasTestDataPrefix(mention.value, prefix));
  if (missing.length > 0) {
    const sample = missing.map((mention) => `${mention.reason} "${mention.value}"`).join(', ');
    return block(
      'G7',
      'PRE-STEP',
      'step',
      false,
      `Test data must start with ${prefix} (case-insensitive): ${sample}`,
      'S2',
      suiteId,
      step.text,
    );
  }
  const bare = mentions.filter((mention) => !includesRunId(mention.value));
  if (bare.length > 0) {
    return warn(
      'W1',
      'PRE-STEP',
      `Identifier omits run_id (recommended, not required): ${bare.map((mention) => mention.value).join(', ')}`,
      suiteId,
      step.text,
    );
  }
  return pass('G7', 'PRE-STEP', mentions.length ? 'Identifiers use the QA prefix' : 'No record identifier in this step', suiteId, step.text);
}

export function guardG8Hygiene(root: string): GuardResult {
  const hits = scanHubForSecrets(root);
  if (hits.length > 0) {
    return block('G8', 'PRE-RUN', 'run', true, `Secret-like literals in the hub: ${hits.map((hit) => hit.message).join('; ')}`);
  }
  return pass('G8', 'PRE-RUN', 'No credential literals in features, registry, or ENV files');
}

export function guardG8Presence(env: EnvConfig, isSet: (name: string) => boolean): GuardResult {
  const required = new Set<string>();
  const notes: string[] = [];
  const add = (name: string) => {
    if (name.length > 0) required.add(name);
  };
  add(env.auth.username_env);
  add(env.auth.password_env);
  for (const role of env.auth.roles ?? []) {
    const resolved = resolveCredentialNames(env, role, isSet);
    if (resolved.fallback && resolved.note) notes.push(resolved.note);
    add(resolved.usernameEnv);
    add(resolved.passwordEnv);
  }
  const missing = [...required].filter((name) => !isSet(name));
  if (missing.length > 0) {
    return block(
      'G8',
      'PRE-RUN',
      'run',
      true,
      `Missing credential env vars before login: ${missing.join(', ')}. Values are not printed.`,
    );
  }
  for (const note of notes) console.log(note);
  const suffix = notes.length > 0 ? ` ${notes.join(' ')}` : '';
  return pass('G8', 'PRE-RUN', `Credential env vars are set: ${[...required].join(', ')}.${suffix}`);
}

function firstUrlAllowed(env: EnvConfig, url: string): boolean {
  if (sameBaseUrl(url, env.base_url)) return true;
  const login = confirmedLoginUrl(env);
  return login !== null && sameBaseUrl(url, login);
}

export function guardG9(leftovers: string[]): GuardResult {
  if (leftovers.length === 0) {
    return pass('G9', 'POST-RUN', 'No tracked AUTO_SMOKE_ or AUTO_ORCH_ records left from this run');
  }
  return warn(
    'G9',
    'POST-RUN',
    `Leftover AUTO_SMOKE_ or AUTO_ORCH_ records: ${leftovers.join(', ')}`,
  );
}

export function tagMismatchWarning(suiteId: string, message: string): GuardResult {
  return warn('W1', 'PRE-SUITE', message, suiteId);
}

function pass(id: GuardResult['id'], checkpoint: GuardResult['checkpoint'], message: string, suiteId?: string, step?: string): GuardResult {
  return guard({ id, checkpoint, status: 'PASS', severity: null, scope: 'run', stopRun: false, message, ...(suiteId ? { suiteId } : {}), ...(step ? { step } : {}) });
}

function warn(id: GuardResult['id'], checkpoint: GuardResult['checkpoint'], message: string, suiteId?: string, step?: string): GuardResult {
  return guard({
    id,
    checkpoint,
    status: 'WARN',
    severity: id === 'G9' ? 'S4' : null,
    scope: 'run',
    stopRun: false,
    message,
    ...(suiteId ? { suiteId } : {}),
    ...(step ? { step } : {}),
  });
}

function skip(id: GuardResult['id'], message: string, suiteId?: string): GuardResult {
  return guard({ id, checkpoint: 'PRE-SUITE', status: 'SKIP', severity: null, scope: 'suite', stopRun: false, message, ...(suiteId ? { suiteId } : {}) });
}

function block(
  id: GuardResult['id'],
  checkpoint: GuardResult['checkpoint'],
  scope: GuardResult['scope'],
  stopRun: boolean,
  message: string,
  severity: GuardResult['severity'] = 'S1',
  suiteId?: string,
  step?: string,
): GuardResult {
  return guard({
    id,
    checkpoint,
    status: 'BLOCK',
    severity,
    scope,
    stopRun,
    message,
    ...(suiteId ? { suiteId } : {}),
    ...(step ? { step } : {}),
  });
}
