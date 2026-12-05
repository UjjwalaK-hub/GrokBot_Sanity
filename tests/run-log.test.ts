import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { appendRunLog, formatRunLogLine, type RunLogRow } from '../src/report/run-log';

const sample: RunLogRow = {
  run_id: 'RUN-20261205-1431-PREPROD',
  started_ist: '2026-12-05 14:31 IST',
  env: 'preprod',
  runner: 'playwright',
  suites: 'PRD-001, SAN-001, [SAN-002]',
  total: 17,
  pass: 17,
  fail: 0,
  flaky: 0,
  blocked: 0,
  skipped: 0,
  s1: 0,
  s2: 0,
  result: 'PASS',
  requester: 'test',
  evidence: '04_RESULTS/evidence/RUN-20261205-1431-PREPROD/',
};

test('appends a row above the marker and refuses duplicates', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qa-log-'));
  const file = join(dir, 'RUN-LOG.md');
  writeFileSync(
    file,
    [
      '| run_id | started_ist |',
      '|---|---|',
      '| RUN-20261205-1430-PREPROD *(EXAMPLE, delete me)* | 2026-12-05 14:30 IST |',
      '<!-- Append new rows above this line, keeping the table contiguous (no blank line between rows). -->',
      '',
    ].join('\n'),
  );
  const first = appendRunLog(file, sample);
  assert.equal(first.appended, true);
  const second = appendRunLog(file, sample);
  assert.equal(second.appended, false);
  const text = readFileSync(file, 'utf8');
  const row = formatRunLogLine(sample);
  assert.ok(text.indexOf(row) < text.indexOf('<!-- Append'));
  assert.equal(text.split(row).length, 2);
  assert.match(text, /EXAMPLE, delete me/);
});
