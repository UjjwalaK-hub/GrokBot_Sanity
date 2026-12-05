export type AttemptStatus = 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';

/**
 * One retry is allowed. A pass on the retry is FLAKY, not a clean PASS.
 * A second failure stays FAIL. The caller must not retry more than once.
 */
export function classifyRetry(input: { status: AttemptStatus; retry: number; blocked?: boolean }): 'PASS' | 'FAIL' | 'SKIPPED' | 'FLAKY' | 'BLOCKED' {
  if (input.blocked) return 'BLOCKED';
  if (input.status === 'skipped') return 'SKIPPED';
  if (input.status === 'passed' && input.retry > 0) return 'FLAKY';
  if (input.status === 'passed') return 'PASS';
  return 'FAIL';
}

export function isFlaky(status: string): boolean {
  return status === 'FLAKY' || status === 'PASS (flaky)';
}
