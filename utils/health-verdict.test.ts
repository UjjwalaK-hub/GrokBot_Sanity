import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildVerdict } from './health-verdict';

const base = {
  envName: 'PRE-PROD',
  configured: true,
  passed: 4,
  criticalFailed: 0,
  otherFailed: 0,
  flaky: 0,
  skipped: 0,
  configGaps: 0,
};

describe('health verdict', () => {
  it('prints a healthy pre-prod line', () => {
    assert.equal(buildVerdict(base).line, 'STUDIO PRE-PROD: HEALTHY');
  });

  it('counts critical smoke failures first', () => {
    assert.equal(
      buildVerdict({ ...base, criticalFailed: 2, otherFailed: 3 }).line,
      'STUDIO PRE-PROD: UNSTABLE (2 critical failures)',
    );
  });

  it('uses the singular when one smoke scenario fails', () => {
    assert.equal(
      buildVerdict({ ...base, criticalFailed: 1 }).line,
      'STUDIO PRE-PROD: UNSTABLE (1 critical failure)',
    );
  });

  it('reports sanity failures when smoke passed', () => {
    assert.equal(
      buildVerdict({ ...base, otherFailed: 1 }).line,
      'STUDIO PRE-PROD: UNSTABLE (1 sanity failure)',
    );
  });

  it('keeps a passing retry visible', () => {
    assert.equal(buildVerdict({ ...base, flaky: 1 }).line, 'STUDIO PRE-PROD: HEALTHY (1 flaky)');
  });

  it('refuses to call an unconfigured run healthy', () => {
    assert.equal(
      buildVerdict({ ...base, configured: false, passed: 0, envName: 'PROD' }).line,
      'STUDIO PROD: NOT CONFIGURED',
    );
  });

  it('treats a run with no passes as unstable', () => {
    assert.equal(
      buildVerdict({ ...base, passed: 0, skipped: 2 }).line,
      'STUDIO PRE-PROD: UNSTABLE (no scenarios passed)',
    );
  });
});
