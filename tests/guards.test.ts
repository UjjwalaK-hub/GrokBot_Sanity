import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EnvConfig } from '../src/config/types';
import { loadEnv } from '../src/config/load-env';
import { classifyStep } from '../src/guards/classify';
import { guardG1, guardG2EnvFlags, guardG2Suite, guardG3Base, guardG3Navigation, guardG4Names, guardG6, guardG7, guardG8Hygiene, guardG8Presence, guardProdWrite } from '../src/guards/guards';
import { hasTestDataPrefix, recordMentions } from '../src/guards/records';
import { scanHubForSecrets } from '../src/guards/secrets';
import { containsPlaceholder, hostnameOf, hostIsAllowed } from '../src/guards/urls';
import { loadFeatureFiles } from '../src/gherkin/parse';
import { repoRoot } from '../src/config/paths';

function fakeEnv(overrides: Partial<EnvConfig> = {}): EnvConfig {
  const env = loadEnv(repoRoot(), 'preprod');
  return {
    ...env,
    ...overrides,
    auth: { ...env.auth, ...overrides.auth },
    test_data: { ...env.test_data, ...overrides.test_data },
    evidence: { ...env.evidence, ...overrides.evidence },
    notifications: { ...env.notifications, ...overrides.notifications },
    timeouts_ms: { ...env.timeouts_ms, ...overrides.timeouts_ms },
  };
}

function fakeProd(base = 'https://admin.bts-studio.com/'): EnvConfig {
  const env = fakeEnv({
    env_id: 'prod',
    display_name: 'prod',
    base_url: base,
    allowed_hosts: [hostnameOf(base) ?? 'admin.bts-studio.com', 'login.microsoftonline.com', 'login.live.com', 'aadcdn.msftauth.net'],
    read_only: true,
    allow_destructive_actions: false,
  });
  env.auth = { ...env.auth, username_env: 'QA_PROD_USER', password_env: 'QA_PROD_PASSWORD', storage_state_path: '.auth/prod.storageState.json' };
  return env;
}

test('G1 rejects unknown envs and accepts the shipped preprod file', () => {
  const preprod = loadEnv(repoRoot(), 'preprod');
  assert.equal(guardG1('staging', null, null).status, 'BLOCK');
  assert.equal(guardG1('preprod', preprod, null).status, 'PASS');
  assert.equal(guardG1('preprod', null, 'missing').status, 'BLOCK');
});

test('G3 blocks placeholder prod URLs and lookalike hosts', () => {
  const prod = loadEnv(repoRoot(), 'prod');
  const preprod = loadEnv(repoRoot(), 'preprod');
  const placeholder = guardG3Base(prod, preprod);
  assert.equal(placeholder.status, 'BLOCK');
  assert.match(placeholder.message, /placeholder/i);

  const live = fakeProd();
  assert.equal(guardG3Base(live, preprod).status, 'PASS');
  assert.equal(containsPlaceholder('<PROD_BASE_URL>'), true);
  assert.equal(hostnameOf('https://admintest.bts-studio.com.evil.com/'), 'admintest.bts-studio.com.evil.com');
  assert.equal(hostIsAllowed('admintest.bts-studio.com.evil.com', preprod), false);
  assert.equal(hostIsAllowed('notadmintest.bts-studio.com', preprod), false);
  assert.equal(hostIsAllowed('admintest.bts-studio.com', preprod), true);

  const offHost = guardG3Navigation(live, preprod, {
    url: 'https://evil.example/phish',
    isFirstDocument: false,
    resourceType: 'document',
  });
  assert.equal(offHost.status, 'BLOCK');
  assert.equal(offHost.severity, 'S1');

  const firstMismatch = guardG3Navigation(live, preprod, {
    url: 'https://admin.bts-studio.com/dashboard',
    isFirstDocument: true,
    resourceType: 'document',
  });
  assert.equal(firstMismatch.status, 'BLOCK');

  const sso = guardG3Navigation(live, preprod, {
    url: 'https://login.microsoftonline.com/common/oauth2/authorize',
    isFirstDocument: false,
    resourceType: 'document',
  });
  assert.equal(sso.status, 'PASS');

  live.allowed_hosts = [...live.allowed_hosts, 'admintest.bts-studio.com'];
  const foreign = guardG3Navigation(live, preprod, {
    url: 'https://admintest.bts-studio.com/',
    isFirstDocument: false,
    resourceType: 'document',
  });
  assert.equal(foreign.status, 'BLOCK');
  assert.match(foreign.message, /other environment/);
});

test('G2 blocks writes on prod and bad prod flags', () => {
  const prod = fakeProd();
  assert.equal(guardG2EnvFlags(prod).status, 'PASS');
  const dirty = fakeProd();
  dirty.read_only = false;
  assert.equal(guardG2EnvFlags(dirty).status, 'BLOCK');
  assert.equal(guardG2EnvFlags(dirty).stopRun, true);

  const readOnly = guardG2Suite(prod, {
    id: 'PRD-001',
    mode: 'read-only',
    envAllow: ['preprod', 'prod'],
    tags: ['@prod-safe', '@smoke', '@P1'],
  });
  assert.equal(readOnly.status, 'PASS');

  const writes = guardG2Suite(prod, {
    id: 'SAN-001',
    mode: 'writes-data',
    envAllow: ['preprod', 'prod'],
    tags: ['@preprod', '@writes-data', '@P1'],
  });
  assert.equal(writes.status, 'BLOCK');
  assert.equal(writes.severity, 'S1');
});

test('G4 requires env-specific credential names', () => {
  const preprod = loadEnv(repoRoot(), 'preprod');
  const prod = loadEnv(repoRoot(), 'prod');
  assert.equal(guardG4Names(preprod, prod).status, 'PASS');
  const swapped = fakeEnv();
  swapped.auth = { ...swapped.auth, username_env: 'QA_PROD_USER' };
  assert.equal(guardG4Names(swapped, prod).status, 'BLOCK');
});

test('G6 allows the prod health steps and blocks destructive ones', () => {
  const prod = fakeProd();
  const preprod = loadEnv(repoRoot(), 'preprod');
  const features = loadFeatureFiles(repoRoot());
  const health = features.find((feature) => feature.idTag === 'SMK-001');
  const writes = features.find((feature) => feature.idTag === 'SAN-004');
  assert.ok(health && writes);
  for (const step of health.steps) {
    const result = guardG6(prod, step.kind, step.text, 'SMK-001');
    assert.equal(result.status, 'PASS', `${step.text} classified ${classifyStep(step.kind, step.text)}`);
  }
  const destructive = writes.steps.filter((step) => classifyStep(step.kind, step.text) !== 'safe');
  assert.ok(destructive.length > 0);
  for (const step of destructive) {
    assert.equal(guardG6(prod, step.kind, step.text).status, 'BLOCK');
    assert.equal(guardG6(preprod, step.kind, step.text).status, 'PASS');
  }
  assert.equal(classifyStep('when', 'I click "View"'), 'safe');
  assert.equal(classifyStep('when', 'I click "Save"'), 'destructive');
  assert.equal(classifyStep('when', 'I click "Do the thing"'), 'doubt');
  assert.equal(guardG6(prod, 'when', 'I click "Do the thing"').status, 'BLOCK');
});

test('G6 network guard aborts prod writes and allows auth posts', () => {
  const prod = fakeProd();
  const preprod = loadEnv(repoRoot(), 'preprod');
  assert.equal(guardProdWrite(prod, 'POST', 'https://admin.bts-studio.com/api/journeys')?.status, 'BLOCK');
  assert.equal(guardProdWrite(prod, 'GET', 'https://admin.bts-studio.com/api/journeys'), null);
  assert.equal(guardProdWrite(prod, 'POST', 'https://admin.bts-studio.com/auth/callback'), null);
  assert.equal(guardProdWrite(prod, 'POST', 'https://login.microsoftonline.com/common/login'), null);
  assert.equal(guardProdWrite(preprod, 'POST', 'https://admintest.bts-studio.com/api/journeys'), null);
});

test('G7 enforces the AUTO_SMOKE_ prefix case-insensitively and skips descriptions', () => {
  const env = loadEnv(repoRoot(), 'preprod');
  assert.equal(env.test_data.prefix, 'AUTO_SMOKE_');
  assert.equal(env.test_data.prefixes_by_tag.orchestration, 'AUTO_ORCH_');
  assert.equal(hasTestDataPrefix('auto_smoke_20261205T154700123Z', 'AUTO_SMOKE_'), true);
  assert.equal(
    guardG7(env, { text: 'I fill "Name" with "AUTO_SMOKE_{stamp}"', table: [] }).status,
    'PASS',
  );
  assert.equal(guardG7(env, { text: 'I fill "Journey name" with "Real journey"', table: [] }).status, 'BLOCK');
  assert.equal(guardG7(env, { text: 'I fill "Description" with "Automated sanity journey"', table: [] }).status, 'PASS');
  assert.equal(guardG7(env, { text: 'I leave "Journey name" empty', table: [] }).status, 'PASS');
  assert.equal(guardG7(env, { text: 'I should see the validation message "Journey name is required"', table: [] }).status, 'PASS');
  const emails = guardG7(env, {
    text: 'I add the participants:',
    table: [
      ['email'],
      ['auto_smoke_member@example.com'],
      ['person@example.com'],
    ],
  });
  assert.equal(emails.status, 'BLOCK');
  const mentions = recordMentions({ text: 'I should see the page heading "Journeys"', table: [] });
  assert.equal(mentions.length, 0);
});

test('G8 scans the hub and checks credential presence without printing values', () => {
  assert.deepEqual(scanHubForSecrets(repoRoot()), []);
  assert.equal(guardG8Hygiene(repoRoot()).status, 'PASS');
  const env = loadEnv(repoRoot(), 'preprod');
  const missing = guardG8Presence(env, () => false);
  assert.equal(missing.status, 'BLOCK');
  assert.match(missing.message, /QA_PREPROD_ADMIN_USER/);
  assert.doesNotMatch(missing.message, /password=/i);
  assert.equal(guardG8Presence(env, () => true).status, 'PASS');
});
