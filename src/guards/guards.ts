import type { EnvConfig, SuiteMode } from '../config/types';
import type { ParsedStep, StepKind } from '../gherkin/parse';
import { classifyStep } from './classify';
import { hasTestDataPrefix, includesRunId, recordMentions } from './records';
import { scanHubForSecrets } from './secrets';
import { guard, type GuardResult } from './types';
import {
  containsPlaceholder,
  hostIsAllowed,
  hostnameOf,
  isAllowedEntryUrl,
  isForeignAppHost,
  isHttpUrl,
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
  if (env.allow_destructive_actions !== false) {
    return block(
      'G2',
      'PRE-RUN',
      'run',
      true,
      'Production ENV must set allow_destructive_actions: false. Only AUTO_SMOKE_ data in the designated client may be created.',
    );
  }
  if (env.read_only) return pass('G2', 'PRE-RUN', 'Production ENV is read-only');
  return pass('G2', 'PRE-RUN', 'Production allows AUTO_SMOKE_ test data only, inside the designated client');
}

/** Suite-level G2. Call only for a suite that is about to run on this env. */
export function guardG2Suite(env: EnvConfig, suite: G2Suite): GuardResult {
  if (env.env_id !== 'prod') {
    const taggedTestData = suite.tags.some((tag) => tag.toLowerCase() === '@test-data');
    if (suite.mode === 'writes-data' && !taggedTestData && suite.envAllow.map((item) => item.toLowerCase()).includes('prod')) {
      return warn('W1', 'PRE-SUITE', `${suite.id} is writes-data but env_allow lists prod; prod will be refused`);
    }
    return pass('G2', 'PRE-SUITE', `${suite.id} is not running on production`, suite.id);
  }
  const tags = suite.tags.map((tag) => tag.toLowerCase());
  const writes = suite.mode === 'writes-data' || tags.includes('@writes-data');
  const preprodOnly = tags.includes('@preprod');
  const prodSafe = tags.includes('@prod-safe');
  const testData = tags.includes('@test-data');
  const allowed = suite.envAllow.map((item) => item.toLowerCase()).includes('prod');
  const client = env.test_data.designated_client;
  if (writes && allowed && testData && !preprodOnly && !containsPlaceholder(client) && client.length > 0) {
    return pass('G2', 'PRE-SUITE', `${suite.id} may create AUTO_SMOKE_ data in the designated client`, suite.id);
  }
  if (!allowed || writes || preprodOnly || !prodSafe || suite.mode !== 'read-only') {
    const why = [
      !allowed ? 'prod is not in env_allow' : '',
      writes ? 'mode or tag is writes-data' : '',
      preprodOnly ? 'tagged @preprod' : '',
      !prodSafe && !testData ? 'missing @prod-safe' : '',
      writes && containsPlaceholder(client) ? 'designated_client is still a placeholder' : '',
      writes && !testData ? 'writes-data suite is not tagged @test-data' : '',
      suite.mode !== 'read-only' && !testData ? `mode is ${suite.mode}` : '',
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
  if (env.login_url && containsPlaceholder(env.login_url)) {
    return block('G3', 'PRE-RUN', 'run', true, `login_url is still a placeholder (${env.login_url}).`);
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
  if (nav.resourceType === 'document' && nav.isFirstDocument && !isAllowedEntryUrl(nav.url, env.base_url, env.login_url)) {
    return block(
      'G3',
      'ON-URL-CHANGE',
      'run',
      true,
      `First URL must be the ENV base_url or login page (${env.login_url || env.base_url}), got ${nav.url}`,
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

const PROD_TEST_DATA_ACTION = /\b(save|create|add|edit|update|delete|archive|publish|reorder|apply|confirm)\b/i;
const PROD_NEVER = /\b(send|invite|notify|share|email)\b/i;

export function guardG6(
  env: EnvConfig,
  kind: StepKind,
  text: string,
  suiteId?: string,
  options?: { testDataSuite?: boolean },
): GuardResult {
  const prodLike = env.env_id === 'prod' || env.read_only || !env.allow_destructive_actions;
  const action = classifyStep(kind, text);
  const labelled = /AUTO_SMOKE_|\{timestamp\}|\{data_prefix\}/i.test(text);
  if (prodLike && options?.testDataSuite && action !== 'safe' && !PROD_NEVER.test(text) && (labelled || PROD_TEST_DATA_ACTION.test(text))) {
    return pass('G6', 'PRE-STEP', 'Test-data action allowed on the labelled AUTO_SMOKE_ record', suiteId, text);
  }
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
  if (env.read_only) {
    return pass('G7', 'PRE-STEP', 'Prefix check does not apply while the environment is read-only', suiteId, step.text);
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
  const required = [
    ...new Set(
      [env.auth.username_env, env.auth.password_env, ...env.roles.flatMap((role) => [role.username_env, role.password_env])].filter(
        (name) => name.length > 0,
      ),
    ),
  ];
  const missing = required.filter((name) => !isSet(name));
  if (missing.length > 0) {
    return block(
      'G8',
      'PRE-RUN',
      'run',
      true,
      `Missing credential env vars before login: ${missing.join(', ')}. Values are not printed.`,
    );
  }
  return pass('G8', 'PRE-RUN', `Credential env vars are set: ${required.join(', ')}`);
}

export function guardG9(leftovers: string[]): GuardResult {
  if (leftovers.length === 0) {
    return pass('G9', 'POST-RUN', 'No tracked AUTO_SMOKE_ records left from this run');
  }
  return warn(
    'G9',
    'POST-RUN',
    `Leftover QA records (not deleted; UI cleanup is still a TODO): ${leftovers.join(', ')}`,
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
