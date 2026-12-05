export type VerdictState = 'HEALTHY' | 'UNSTABLE' | 'NOT CONFIGURED';

export type VerdictCounts = {
  envName: string;
  configured: boolean;
  passed: number;
  criticalFailed: number;
  otherFailed: number;
  flaky: number;
  skipped: number;
  configGaps: number;
  cleanupFailed?: number;
};

export type Verdict = {
  line: string;
  state: VerdictState;
};

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function buildVerdict(input: VerdictCounts): Verdict {
  const label = `STUDIO ${input.envName.trim().toUpperCase()}`;
  if (!input.configured) {
    return { line: `${label}: NOT CONFIGURED`, state: 'NOT CONFIGURED' };
  }
  if (input.criticalFailed > 0) {
    return {
      line: `${label}: UNSTABLE (${plural(input.criticalFailed, 'critical failure')})`,
      state: 'UNSTABLE',
    };
  }
  if (input.otherFailed > 0) {
    return {
      line: `${label}: UNSTABLE (${plural(input.otherFailed, 'sanity failure')})`,
      state: 'UNSTABLE',
    };
  }
  const cleanupFailed = input.cleanupFailed ?? 0;
  if (cleanupFailed > 0) {
    return {
      line: `${label}: UNSTABLE (cleanup failed for ${plural(cleanupFailed, 'entity', 'entities')})`,
      state: 'UNSTABLE',
    };
  }
  if (input.configGaps > 0) {
    return {
      line: `${label}: UNSTABLE (${plural(input.configGaps, 'check')} skipped; test client or simulation is not configured)`,
      state: 'UNSTABLE',
    };
  }
  if (input.passed === 0) {
    return { line: `${label}: UNSTABLE (no scenarios passed)`, state: 'UNSTABLE' };
  }
  if (input.flaky > 0) {
    return { line: `${label}: HEALTHY (${input.flaky} flaky)`, state: 'HEALTHY' };
  }
  return { line: `${label}: HEALTHY`, state: 'HEALTHY' };
}

export type ScenarioResult = {
  title: string;
  project: string;
  status: string;
  critical: boolean;
  flaky: boolean;
  configGap: boolean;
  detail: string;
};

export function countsFrom(envName: string, configured: boolean, results: ScenarioResult[]): VerdictCounts {
  return {
    envName,
    configured,
    passed: results.filter((result) => result.status === 'passed').length,
    criticalFailed: results.filter((result) => result.critical && isFailure(result.status)).length,
    otherFailed: results.filter((result) => !result.critical && isFailure(result.status)).length,
    flaky: results.filter((result) => result.flaky).length,
    skipped: results.filter((result) => result.status === 'skipped').length,
    configGaps: results.filter((result) => result.configGap).length,
  };
}

function isFailure(status: string): boolean {
  return status === 'failed' || status === 'timedOut' || status === 'interrupted';
}

export function formatReport(verdict: Verdict, counts: VerdictCounts, results: ScenarioResult[]): string {
  const lines = [
    verdict.line,
    `Passed: ${counts.passed}  Failed: ${counts.criticalFailed + counts.otherFailed}  Flaky: ${counts.flaky}  Skipped: ${counts.skipped}`,
  ];
  const problems = results.filter((result) => isFailure(result.status) || result.flaky || result.configGap);
  for (const problem of problems.slice(0, 15)) {
    const kind = problem.flaky ? 'FLAKY' : problem.configGap ? 'CONFIG' : problem.critical ? 'CRITICAL' : 'FAIL';
    lines.push(`- [${kind}] ${problem.title}`);
  }
  if (!counts.configured) {
    lines.push('Set BASE_URL and the Admin and Facilitator credentials. See .env.example. No browser was launched.');
  }
  return lines.join('\n');
}
