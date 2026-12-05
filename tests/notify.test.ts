import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notifyRun } from '../src/notify/notify';

const request = {
  result: 'PASS' as const,
  env: 'preprod',
  runId: 'RUN-20261205-1430-PREPROD',
  summaryText: 'QA SANITY RUN  RUN-20261205-1430-PREPROD\nScenarios: 3 | PASS 3 | FAIL 0 | BLOCKED 0 | SKIPPED 0\nSeverity: S1 0 | S2 0 | S3 0 | S4 0\n',
  slackChannel: '#qa-sanity',
  emailTo: ['qa@example.com'],
  evidence: '04_RESULTS/evidence/RUN-20261205-1430-PREPROD/',
};

test('notifications are off when QA_NOTIFY is empty', async () => {
  let called = false;
  const result = await notifyRun(request, {
    notify: '',
    webhookUrl: 'https://example.test/hook',
    fetchImpl: async () => {
      called = true;
      return new Response('ok');
    },
  });
  assert.equal(result.enabled, false);
  assert.equal(result.slack, 'disabled');
  assert.equal(result.email, 'disabled');
  assert.equal(called, false);
});

test('slack posts the summary and email is recorded, not sent', async () => {
  let body = '';
  const result = await notifyRun(request, {
    notify: 'slack,email',
    webhookUrl: 'https://example.test/hook',
    fetchImpl: async (_url, init) => {
      body = String(init?.body ?? '');
      return new Response('ok', { status: 200 });
    },
  });
  assert.equal(result.slack, 'sent');
  assert.equal(result.email, 'recorded');
  assert.match(body, /white_check_mark: PASS/);
  assert.match(body, /RUN-20261205-1430-PREPROD/);
  assert.match(result.emailMessage?.subject ?? '', /\[QA PASS\] preprod/);
});
