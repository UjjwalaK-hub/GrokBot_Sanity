import type { ScenarioResult, ScenarioStatus } from '../config/types';

const PASSING: ReadonlySet<string> = new Set(['PASS', 'PASS (flaky)', 'FLAKY', 'SKIPPED']);

export interface VerdictInput {
  envId: string;
  dryRun: boolean;
  /** Guard or selection blocked the run before scenarios executed. */
  runBlocked: boolean;
  scenarios: Pick<ScenarioResult, 'status' | 'severity' | 'suite_id'>[];
  smokeSuiteIds: ReadonlySet<string>;
}

/** Critical means a smoke failure or an S1/S2 failure or block. Flaky passes are not critical. */
export function criticalFailureCount(input: Pick<VerdictInput, 'scenarios' | 'smokeSuiteIds' | 'runBlocked'>): number {
  if (input.runBlocked && input.scenarios.length === 0) return 1;
  return input.scenarios.filter((scenario) => isCritical(scenario, input.smokeSuiteIds)).length;
}

export function healthVerdict(input: VerdictInput): string {
  const label = input.envId === 'prod' ? 'PROD' : 'PRE-PROD';
  const critical = criticalFailureCount(input);
  const dry = input.dryRun ? ' (dry run)' : '';
  if (critical === 0) return `STUDIO ${label}: HEALTHY${dry}`;
  const noun = critical === 1 ? 'critical failure' : 'critical failures';
  return `STUDIO ${label}: UNSTABLE (${critical} ${noun})${dry}`;
}

export function isCritical(
  scenario: { status: ScenarioStatus | string; severity: string | null; suite_id: string },
  smokeSuiteIds: ReadonlySet<string>,
): boolean {
  if (PASSING.has(scenario.status)) return false;
  if (scenario.status !== 'FAIL' && scenario.status !== 'BLOCKED') return false;
  if (smokeSuiteIds.has(scenario.suite_id) || scenario.suite_id.startsWith('SMK')) return true;
  return scenario.severity === 'S1' || scenario.severity === 'S2';
}
