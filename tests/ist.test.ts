import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatIstStamp, formatIstSummary, formatRunId } from '../src/time/ist';

test('formats IST run ids at UTC+05:30', () => {
  const noonUtc = new Date('2026-12-05T09:00:00.000Z');
  assert.equal(formatRunId(noonUtc, 'preprod'), 'RUN-20261205-1430-PREPROD');
  assert.equal(formatIstStamp(noonUtc), '2026-12-05 14:30 IST');
  assert.equal(formatIstSummary(noonUtc), '05 Dec 2026, 14:30 IST');
});

test('rolls the IST date at midnight', () => {
  const utc = new Date('2026-12-05T18:30:00.000Z');
  assert.equal(formatRunId(utc, 'prod'), 'RUN-20261206-0000-PROD');
  assert.equal(formatIstStamp(utc), '2026-12-06 00:00 IST');
});
