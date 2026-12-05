import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isStepMatch, matchStep } from '../src/gherkin/match';
import { loadFeatureFiles } from '../src/gherkin/parse';
import { repoRoot } from '../src/config/paths';
import { buildPlan } from '../src/plan/build-plan';
import { formatRunSummary } from '../src/report/summary';

const root = repoRoot();
const fixed = new Date('2026-12-05T09:00:00.000Z');

test('every starter step matches exactly one catalogue expression', () => {
  const features = loadFeatureFiles(root);
  const texts = features.flatMap((feature) => feature.steps.map((step) => step.text));
  assert.ok(texts.length > 20);
  for (const text of texts) {
    const matched = matchStep(text);
    assert.equal(isStepMatch(matched), true, text);
  }
});

test('parses smoke and sanity scenarios and does not ship orchestration', () => {
  const features = loadFeatureFiles(root);
  const total = features.reduce(
    (sum, feature) => sum + feature.scenarios.reduce((inner, scenario) => inner + scenario.rows.length, 0),
    0,
  );
  assert.ok(total > 20);
  assert.ok(features.some((feature) => feature.tags.includes('@smoke')));
  assert.ok(features.some((feature) => feature.tags.includes('@sanity')));
  assert.equal(features.some((feature) => feature.tags.includes('@orchestration')), false);
  const unverified = features.flatMap((feature) => feature.scenarios).filter((scenario) => scenario.name.startsWith('UNVERIFIED - needs confirmation'));
  assert.ok(unverified.length > 10);
});

test('preprod full_preprod dry run passes guards and plans every suite', () => {
  const plan = buildPlan({
    root,
    envId: 'preprod',
    selection: 'full_preprod',
    requester: 'test',
    dryRun: true,
    now: fixed,
    checkSecrets: false,
  });
  assert.equal(plan.usage_error, null);
  assert.equal(plan.result, 'PASS', plan.block_reason ?? plan.guards.filter((guard) => guard.status === 'BLOCK').map((guard) => guard.message).join('\n'));
  assert.equal(plan.will_execute, true);
  assert.ok(plan.features.map((feature) => feature.id).includes('SMK-001'));
  assert.ok(plan.features.map((feature) => feature.id).includes('SAN-004'));
  assert.ok(plan.scenario_total > 20);
  assert.equal(plan.run_id, 'RUN-20261205-1430-PREPROD');
  const blocked = plan.guards.filter((guard) => guard.status === 'BLOCK');
  assert.deepEqual(blocked, []);
  const summary = formatRunSummary({ plan, scenarios: [], evidence: '04_RESULTS/evidence/example/', endedAt: fixed });
  assert.match(summary, /^STUDIO PRE-PROD: HEALTHY/);
  assert.ok(summary.includes('QA SANITY DRY RUN  RUN-20261205-1430-PREPROD'));
  assert.match(summary, /Result: PASS/);
  assert.match(summary, /05 Dec 2026, 14:30 IST/);
  assert.match(summary, /SMK-001 .+PLANNED/);
  assert.match(summary, /Guards: all passed/);
});

test('smoke on preprod plans only the smoke suites', () => {
  const plan = buildPlan({
    root,
    envId: 'preprod',
    selection: 'smoke',
    requester: 'test',
    dryRun: true,
    now: fixed,
    checkSecrets: false,
  });
  assert.equal(plan.result, 'PASS');
  assert.deepEqual(plan.features.map((feature) => feature.id), ['SMK-001', 'SMK-002', 'SMK-003', 'SMK-004']);
});

test('prod dry run is blocked while the base URL is a placeholder', () => {
  const plan = buildPlan({
    root,
    envId: 'prod',
    selection: 'prod_health',
    requester: 'test',
    dryRun: true,
    now: fixed,
    checkSecrets: false,
  });
  assert.equal(plan.result, 'BLOCKED');
  assert.equal(plan.will_execute, false);
  assert.equal(plan.features.length, 0);
  const g3 = plan.guards.find((guard) => guard.id === 'G3' && guard.status === 'BLOCK');
  assert.ok(g3);
  assert.match(g3.message, /<PROD_BASE_URL>|placeholder/i);
  const summary = formatRunSummary({ plan, scenarios: [], evidence: '04_RESULTS/evidence/example/', endedAt: fixed });
  assert.match(summary, /^STUDIO PROD: BLOCKED/);
  assert.match(summary, /Result: BLOCKED/);
  assert.match(summary, /G3/);
});

test('selecting a writes-data suite on prod is not executed', () => {
  const plan = buildPlan({
    root,
    envId: 'prod',
    selection: 'SAN-004',
    requester: 'test',
    dryRun: true,
    now: fixed,
    checkSecrets: false,
  });
  assert.equal(plan.will_execute, false);
  const suite = plan.suites.find((item) => item.id === 'SAN-004');
  assert.ok(suite);
  assert.notEqual(suite.disposition, 'run');
});

test('unknown selection is a usage error and an unknown id is G5', () => {
  const typo = buildPlan({
    root,
    envId: 'preprod',
    selection: 'nope',
    requester: 'test',
    dryRun: true,
    now: fixed,
    checkSecrets: false,
  });
  assert.ok(typo.usage_error);

  const missing = buildPlan({
    root,
    envId: 'preprod',
    selection: 'SAN-999',
    requester: 'test',
    dryRun: true,
    now: fixed,
    checkSecrets: false,
  });
  assert.equal(missing.result, 'BLOCKED');
  assert.ok(missing.guards.some((guard) => guard.id === 'G5' && guard.status === 'BLOCK'));
});

test('a real run without credential env vars is blocked by G8 and does not need the values printed', () => {
  const plan = buildPlan({
    root,
    envId: 'preprod',
    selection: 'smoke',
    requester: 'test',
    dryRun: false,
    now: fixed,
    checkSecrets: true,
    isSecretSet: () => false,
  });
  assert.equal(plan.will_execute, false);
  const g8 = plan.guards.find((guard) => guard.id === 'G8' && guard.status === 'BLOCK');
  assert.ok(g8);
  assert.match(g8.message, /QA_PREPROD_ADMIN_USER/);
  assert.doesNotMatch(JSON.stringify(plan), /super-secret-password/);
});
