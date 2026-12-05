import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyRegistry, leftovers, registerCreated, registerDeleted } from '../src/cleanup/registry';
import { classifyRetry } from '../src/verdict/flaky';
import { criticalFailureCount, healthVerdict } from '../src/verdict/health';

test('cleanup registry tracks AUTO_SMOKE records and ignores other names', () => {
  let registry = emptyRegistry('RUN-1', 'AUTO_SMOKE_20261205152030');
  registry = registerCreated(registry, 'AUTO_SMOKE_20261205152030_journey', 'journey');
  registry = registerCreated(registry, 'Real learner journey', 'journey');
  registry = registerCreated(registry, 'AUTO_SMOKE_20261205152030_cohort', 'cohort');
  assert.equal(leftovers(registry).length, 2);
  registry = registerDeleted(registry, 'AUTO_SMOKE_20261205152030_journey');
  assert.deepEqual(
    leftovers(registry).map((record) => record.name),
    ['AUTO_SMOKE_20261205152030_cohort'],
  );
});

test('a pass on the single retry is FLAKY and a clean pass is PASS', () => {
  assert.equal(classifyRetry({ status: 'passed', retry: 0 }), 'PASS');
  assert.equal(classifyRetry({ status: 'passed', retry: 1 }), 'FLAKY');
  assert.equal(classifyRetry({ status: 'failed', retry: 1 }), 'FAIL');
  assert.equal(classifyRetry({ status: 'skipped', retry: 0 }), 'SKIPPED');
  assert.equal(classifyRetry({ status: 'passed', retry: 1, blocked: true }), 'BLOCKED');
});

test('health verdict treats smoke failures and S1/S2 as critical', () => {
  const smoke = new Set(['SMK-001']);
  assert.equal(
    healthVerdict({ envId: 'preprod', dryRun: false, runBlocked: false, scenarios: [], smokeSuiteIds: smoke }),
    'STUDIO PRE-PROD: HEALTHY',
  );
  assert.equal(
    healthVerdict({
      envId: 'prod',
      dryRun: true,
      runBlocked: true,
      scenarios: [],
      smokeSuiteIds: smoke,
    }),
    'STUDIO PROD: UNSTABLE (1 critical failure) (dry run)',
  );
  const scenarios = [
    { status: 'FLAKY' as const, severity: null, suite_id: 'SMK-003' },
    { status: 'FAIL' as const, severity: 'S2' as const, suite_id: 'SAN-040' },
    { status: 'FAIL' as const, severity: 'S4' as const, suite_id: 'SAN-090' },
    { status: 'FAIL' as const, severity: 'S3' as const, suite_id: 'SMK-004' },
  ];
  assert.equal(criticalFailureCount({ scenarios, smokeSuiteIds: smoke, runBlocked: false }), 2);
  assert.match(healthVerdict({ envId: 'preprod', dryRun: false, runBlocked: false, scenarios, smokeSuiteIds: smoke }), /UNSTABLE \(2 critical failures\)/);
});
