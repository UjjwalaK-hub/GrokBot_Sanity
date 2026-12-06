import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadEnv } from '../src/config/load-env';
import { repoRoot } from '../src/config/paths';
import { isRealNotificationSend } from '../src/guards/classify';
import { guardG2Suite, guardProdWrite } from '../src/guards/guards';
import { CONFIG_GAPS, describeLocator, LOCATORS, loginControlsConfirmed } from '../src/pages/locators';
import { criticalFailureCount, verdictLine } from '../src/report/summary';
import { runCleanup } from '../src/runtime/cleanup';
import { entityName, prefixForTag, staleNames } from '../src/runtime/names';
import { applySafetyOverrides } from '../src/runtime/safety';
import type { ScenarioResult } from '../src/config/types';

test('data prefixes keep AUTO_SMOKE_ for this suite and reserve AUTO_ORCH_', () => {
  assert.equal(prefixForTag('smoke'), 'AUTO_SMOKE_');
  assert.equal(prefixForTag('@sanity'), 'AUTO_SMOKE_');
  assert.equal(prefixForTag('orchestration'), 'AUTO_ORCH_');
  assert.match(entityName('smoke', new Date('2026-12-05T15:47:00.123Z')), /^AUTO_SMOKE_20261205T154700123Z$/);
  assert.match(entityName('orchestration', new Date('2026-12-05T15:47:00.123Z')), /^AUTO_ORCH_20261205T154700123Z$/);
  assert.deepEqual(staleNames(['AUTO_SMOKE_20261205T154600123Z', 'AUTO_SMOKE_20261205T154800123Z'], '20261205T154700123Z'), [
    'AUTO_SMOKE_20261205T154600123Z',
  ]);
});

test('teardown attempts every target and keeps going after a failure', async () => {
  const seen: string[] = [];
  const report = await runCleanup({
    ledger: [{ name: 'AUTO_SMOKE_20261205T154700123Z', tag: 'smoke', kind: 'journey', runId: 'r', createdAt: '' }],
    visible: ['AUTO_SMOKE_20261205T154600123Z'],
    currentStamp: '20261205T154700123Z',
    archive: async (name) => {
      seen.push(name);
      if (seen.length === 1) throw new Error('archive control missing');
    },
  });
  assert.equal(report.attempted, 2);
  assert.equal(seen.length, 2);
  assert.equal(report.failed.length, 1);
  assert.equal(report.archived.length, 1);
});

test('DRY_RUN and READ_ONLY override the YAML, and prod stays read-only', () => {
  const preprod = loadEnv(repoRoot(), 'preprod');
  const dry = applySafetyOverrides(preprod, { DRY_RUN: '1' });
  assert.equal(dry.read_only, true);
  assert.equal(dry.safety.writes_disabled, true);
  assert.equal(dry.safety.reason, 'DRY_RUN');
  const flagged = applySafetyOverrides(preprod, { READ_ONLY: 'true' });
  assert.equal(flagged.safety.reason, 'READ_ONLY');

  const prod = loadEnv(repoRoot(), 'prod');
  assert.equal(prod.safety.writes_disabled, true);
  assert.equal(prod.read_only, true);
  const allowed = applySafetyOverrides(prod, { QA_ALLOW_PROD_WRITES: 'true' });
  assert.equal(allowed.safety.prod_writes_allowed, true);
  const stillDry = applySafetyOverrides(prod, { QA_ALLOW_PROD_WRITES: 'true', DRY_RUN: '1' });
  assert.equal(stillDry.safety.prod_writes_allowed, false);
  assert.equal(stillDry.safety.writes_disabled, true);

  const writes = guardG2Suite(allowed, {
    id: 'SAN-004',
    mode: 'writes-data',
    envAllow: ['preprod', 'prod'],
    tags: ['@writes-data', '@sanity'],
  });
  assert.equal(writes.status, 'BLOCK');
  assert.match(writes.message, /designated test client/);
});

test('prod network writes stay blocked until the request marker is a confirmed fragment', () => {
  const loaded = applySafetyOverrides(loadEnv(repoRoot(), 'prod'), {
    QA_ALLOW_PROD_WRITES: 'true',
    QA_PROD_TEST_CLIENT: 'client-from-owner',
    QA_PROD_TEST_COHORT: 'cohort-from-owner',
  });
  const prod = { ...loaded, base_url: 'https://admin.example/' };
  assert.equal(guardProdWrite(prod, 'POST', 'https://admin.example/api/journeys')?.status, 'BLOCK');
  const marked = {
    ...prod,
    prod_writes: { ...prod.prod_writes, request_marker: 'client-from-owner' },
  };
  assert.equal(guardProdWrite(marked, 'POST', 'https://admin.example/clients/client-from-owner/journeys'), null);
  assert.equal(guardProdWrite(marked, 'POST', 'https://admin.example/clients/other/journeys')?.status, 'BLOCK');
});

test('notification sends are refused and confirmed locators stay role, test id, or label', () => {
  assert.equal(isRealNotificationSend('I send the notification'), true);
  assert.equal(isRealNotificationSend('I invite the users'), true);
  assert.equal(isRealNotificationSend('I create a notification item named with the run data prefix'), false);
  assert.equal(isRealNotificationSend('the notification logs should be visible'), false);
  assert.deepEqual(describeLocator({ state: 'confirmed', by: 'role', role: 'button', name: 'example' }), {
    method: 'getByRole',
    role: 'button',
    name: 'example',
    exact: true,
  });
  assert.deepEqual(describeLocator({ state: 'confirmed', by: 'testid', testId: 'example' }), {
    method: 'getByTestId',
    testId: 'example',
  });
  assert.deepEqual(describeLocator({ state: 'confirmed', by: 'label', name: 'example' }), {
    method: 'getByLabel',
    name: 'example',
    exact: true,
  });
});

test('the summary verdict names HEALTHY and UNSTABLE', () => {
  assert.equal(verdictLine('preprod', 'PASS', 0, 0), 'STUDIO PRE-PROD: HEALTHY');
  assert.equal(verdictLine('prod', 'UNSTABLE', 2, 2), 'STUDIO PROD: UNSTABLE (2 critical failures)');
  assert.equal(verdictLine('preprod', 'BLOCKED', 0, 0), 'STUDIO PRE-PROD: BLOCKED');
  const scenarios = [
    { suite_id: 'SMK-001', status: 'FAIL' },
    { suite_id: 'SAN-004', status: 'FAIL' },
  ] as ScenarioResult[];
  assert.equal(criticalFailureCount(scenarios), 1);
});

test('preprod login and admin home locators are confirmed and prod placeholders stay', () => {
  const assumptions = readFileSync(join(repoRoot(), 'ASSUMPTIONS.md'), 'utf8');
  const confirmed = assumptions.split('## Confirmed on pre-prod 2026-12-06')[1]?.split('## ')[0] ?? '';
  const open = assumptions.split('## Open Items')[1] ?? '';
  assert.match(confirmed, /Sign in to your account/);
  assert.match(confirmed, /Choose your app/);
  assert.match(confirmed, /User menu/);
  assert.match(confirmed, /\/open-facilitator/);
  assert.doesNotMatch(open, /login page heading/);
  assert.doesNotMatch(open, /main sidebar item/);
  assert.match(open, /landing route after the Facilitator app chooser selection/);
  assert.match(open, /page content after the Library card \(\/media\)/);

  const preprod = loadEnv(repoRoot(), 'preprod');
  const prod = loadEnv(repoRoot(), 'prod');
  assert.equal(preprod.auth.method, 'email_password');
  assert.equal(preprod.auth.login_page.heading_text, 'Sign in to your account');
  assert.equal(preprod.auth.login_page.email_placeholder, 'Email address');
  assert.equal(preprod.auth.login_page.sign_in_button_text, 'Sign in');
  assert.equal(preprod.auth.sso_button_text, 'Sign in with Microsoft');
  assert.equal(preprod.auth.post_login_marker, 'User menu');
  const pattern = new RegExp(preprod.auth.post_login_url_pattern);
  assert.equal(pattern.test('https://admintest.bts-studio.com/'), true);
  assert.equal(pattern.test('https://admintest.bts-studio.com'), true);
  assert.equal(pattern.test('https://admintest.bts-studio.com/login'), false);
  assert.equal(pattern.test('https://admintest.bts-studio.com/media'), false);
  assert.match(prod.auth.login_page.heading_text, /^TODO_CONFIRM_LOCATOR:/);
  assert.match(prod.auth.sso_button_text, /^TODO_CONFIRM_LOCATOR:/);
  assert.match(prod.auth.post_login_url_pattern, /^TODO_CONFIRM_LOCATOR:/);
  assert.match(prod.auth.post_login_marker, /^TODO_CONFIRM_LOCATOR:/);
  assert.match(prod.auth.login_path, /^TODO_CONFIRM_LOCATOR:/);
  assert.equal(prod.auth.method, 'microsoft_sso');

  assert.equal(loginControlsConfirmed(), true);
  assert.equal(LOCATORS.landingFacilitator.state, 'unconfirmed');
  assert.equal(LOCATORS.sessionExpiry.state, 'unconfirmed');
  assert.equal(LOCATORS.invalidLoginError.state, 'unconfirmed');
  assert.equal(LOCATORS.prodLoginPath.state, 'unconfirmed');
  assert.equal(LOCATORS.libraryDestination.state, 'unconfirmed');
  const submit = LOCATORS.loginSubmit;
  const email = LOCATORS.loginEmail;
  const microsoft = LOCATORS.loginMicrosoft;
  const clients = LOCATORS.dashboard;
  const library = LOCATORS.homeLibrary;
  assert.equal(submit.state, 'confirmed');
  assert.equal(email.state, 'confirmed');
  assert.equal(microsoft.state, 'confirmed');
  assert.equal(clients.state, 'confirmed');
  assert.equal(library.state, 'confirmed');
  if (submit.state !== 'confirmed' || email.state !== 'confirmed' || microsoft.state !== 'confirmed' || clients.state !== 'confirmed' || library.state !== 'confirmed') {
    return;
  }
  assert.deepEqual(describeLocator(submit), { method: 'getByRole', role: 'button', name: 'Sign in', exact: true });
  assert.deepEqual(describeLocator(email), { method: 'getByLabel', name: 'Email address', exact: true });
  assert.deepEqual(describeLocator(microsoft), { method: 'getByRole', role: 'button', name: 'Sign in with Microsoft', exact: true });
  assert.deepEqual(describeLocator(clients), { method: 'getByRole', role: 'heading', name: 'Clients', exact: true, level: 2 });
  assert.deepEqual(describeLocator(library), { method: 'getByRole', role: 'link', name: 'Library', exact: false });
});

test('Open Items lists every unconfirmed locator and config gap', () => {
  const open = readFileSync(join(repoRoot(), 'ASSUMPTIONS.md'), 'utf8').split('## Open Items')[1] ?? '';
  assert.ok(open.length > 0);
  for (const spec of Object.values(LOCATORS)) {
    if (spec.state === 'unconfirmed') assert.ok(open.includes(spec.token), spec.token);
  }
  for (const token of Object.values(CONFIG_GAPS)) {
    assert.ok(open.includes(token), token);
  }
});
