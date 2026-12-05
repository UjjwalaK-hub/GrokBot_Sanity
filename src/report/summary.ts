import type { RunStatus, ScenarioResult, ScenarioStatus, Severity } from '../config/types';
import type { GuardResult } from '../guards/types';
import type { PlanSuite, RunPlan } from '../plan/build-plan';
import { formatDuration, formatIstSummary } from '../time/ist';

export interface SuiteRollup {
  id: string;
  title: string;
  status: string;
  pass: number;
  total: number;
  reason: string;
}

export interface SummaryIssue {
  severity: Severity | 'S1';
  suite_id: string;
  scenario_no: number | null;
  scenario: string;
  actual: string;
}

export function guardsLine(guards: GuardResult[]): string {
  const blocked = unique(guards.filter((item) => item.status === 'BLOCK').map((item) => item.id));
  const warned = unique(guards.filter((item) => item.status === 'WARN').map((item) => item.id));
  const base = blocked.length > 0 ? blocked.join(', ') : 'all passed';
  return warned.length > 0 ? `${base}; warnings: ${warned.join(', ')}` : base;
}

export function rollupStatuses(statuses: readonly string[]): RunStatus | 'SKIPPED' {
  const normalized = statuses.map((status) => (status === 'FLAKY' ? 'PASS' : status));
  if (normalized.includes('FAIL')) return 'FAIL';
  if (normalized.includes('BLOCKED')) return 'BLOCKED';
  if (normalized.includes('PASS')) return 'PASS';
  if (normalized.length > 0 && normalized.every((status) => status === 'SKIPPED')) return 'SKIPPED';
  return 'PASS';
}

export function suiteRollups(plan: RunPlan, scenarios: ScenarioResult[]): SuiteRollup[] {
  return plan.suites.map((suite) => {
    const rows = scenarios.filter((scenario) => scenario.suite_id === suite.id);
    if (rows.length === 0) return fromDisposition(suite);
    const pass = rows.filter((row) => row.status === 'PASS' || row.status === 'FLAKY').length;
    const status = rollupStatuses(rows.map((row) => row.status));
    return { id: suite.id, title: suite.title, status, pass, total: rows.length, reason: suite.reason };
  });
}

export function countScenarios(scenarios: ScenarioResult[]): { total: number; pass: number; fail: number; flaky: number; blocked: number; skipped: number } {
  return {
    total: scenarios.length,
    pass: scenarios.filter((scenario) => scenario.status === 'PASS').length,
    fail: scenarios.filter((scenario) => scenario.status === 'FAIL').length,
    flaky: scenarios.filter((scenario) => scenario.status === 'FLAKY').length,
    blocked: scenarios.filter((scenario) => scenario.status === 'BLOCKED').length,
    skipped: scenarios.filter((scenario) => scenario.status === 'SKIPPED').length,
  };
}

export function criticalFailureCount(scenarios: ScenarioResult[]): number {
  return scenarios.filter((scenario) => scenario.status === 'FAIL' && scenario.suite_id.startsWith('SMK-')).length;
}

export function verdictLine(envId: string, result: RunStatus, critical: number, failures: number): string {
  const name = envId.toLowerCase() === 'prod' ? 'PROD' : 'PRE-PROD';
  if (result === 'UNSTABLE') return `STUDIO ${name}: UNSTABLE (${critical} critical failures)`;
  if (result === 'FAIL') return `STUDIO ${name}: FAIL (${failures} failures)`;
  if (result === 'BLOCKED') return `STUDIO ${name}: BLOCKED`;
  return `STUDIO ${name}: HEALTHY`;
}

export function scenarioTable(scenarios: ScenarioResult[]): string {
  if (scenarios.length === 0) return '';
  const header = '| Scenario | Status | Severity | Evidence |';
  const rule = '| --- | --- | --- | --- |';
  const rows = scenarios.map((scenario) => {
    const calls = scenario.network_failures.length > 0 ? scenario.network_failures.slice(0, 3).join('; ') : 'none';
    const evidence = `console ${scenario.console_errors}; failed calls ${calls}; ${scenario.evidence || 'no screenshot'}`;
    const title = `${scenario.suite_id} ${scenario.scenario}`.replaceAll('|', '/');
    return `| ${title} | ${scenario.status} | ${scenario.severity ?? '-'} | ${evidence.replaceAll('|', '/')} |`;
  });
  return ['', header, rule, ...rows, ''].join('\n');
}

export function severityCounts(guards: GuardResult[], scenarios: ScenarioResult[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { S1: 0, S2: 0, S3: 0, S4: 0 };
  const counted = scenarios.filter((scenario) => scenario.severity && (scenario.status === 'FAIL' || scenario.status === 'BLOCKED'));
  if (counted.length > 0) {
    for (const scenario of counted) {
      if (scenario.severity) counts[scenario.severity] += 1;
    }
    return counts;
  }
  for (const item of guards) {
    if (item.status === 'BLOCK' && item.severity) counts[item.severity] += 1;
  }
  return counts;
}

export function topIssues(guards: GuardResult[], scenarios: ScenarioResult[]): SummaryIssue[] {
  const fromScenarios: SummaryIssue[] = scenarios
    .filter((scenario) => scenario.status === 'FAIL' || scenario.status === 'BLOCKED')
    .map((scenario) => ({
      severity: scenario.severity ?? 'S2',
      suite_id: scenario.suite_id,
      scenario_no: scenario.scenario_no,
      scenario: scenario.scenario,
      actual: scenario.actual ?? scenario.notes ?? scenario.reason_code ?? scenario.status,
    }));
  if (fromScenarios.length > 0) return fromScenarios.sort(bySeverity).slice(0, 10);
  return guards
    .filter((item) => item.status === 'BLOCK')
    .map((item) => ({
      severity: item.severity ?? 'S1',
      suite_id: item.suiteId ?? 'GUARD',
      scenario_no: null,
      scenario: item.id,
      actual: item.message,
    }))
    .sort(bySeverity)
    .slice(0, 10);
}

export function formatRunSummary(input: {
  plan: RunPlan;
  scenarios: ScenarioResult[];
  evidence: string;
  endedAt: Date;
}): string {
  const counts = countScenarios(input.scenarios);
  const severity = severityCounts(input.plan.guards, input.scenarios);
  const suites = suiteRollups(input.plan, input.scenarios);
  const issues = topIssues(input.plan.guards, input.scenarios);
  const duration = formatDuration(Math.max(0, (input.endedAt.getTime() - input.plan.started.getTime()) / 1000));
  const result = input.plan.dry_run ? input.plan.result : runResult(input.plan, suites, input.scenarios);
  const critical = criticalFailureCount(input.scenarios);
  const title = input.plan.dry_run ? 'QA SANITY DRY RUN' : 'QA SANITY RUN';
  const lines = [
    verdictLine(input.plan.env_id, result, critical, counts.fail),
    `${title}  ${input.plan.run_id}`,
    `Env: ${input.plan.env_id} (${input.plan.base_url || 'unknown'})   Started: ${formatIstSummary(input.plan.started)}   Duration: ${duration.m}m ${duration.s}s`,
    `Trigger: on demand by ${input.plan.requester}   Selection: ${input.plan.selection}`,
    `Result: ${result}`,
    `Suites: ${suites.length}  Scenarios: ${input.plan.dry_run ? input.plan.scenario_total : counts.total} | PASS ${counts.pass} | FAIL ${counts.fail} | FLAKY ${counts.flaky} | BLOCKED ${counts.blocked} | SKIPPED ${counts.skipped}`,
    `Severity: S1 ${severity.S1} | S2 ${severity.S2} | S3 ${severity.S3} | S4 ${severity.S4}`,
    `Guards: ${guardsLine(input.plan.guards)}`,
    '',
    'Per suite:',
    ...(suites.length > 0 ? suites.map((suite) => formatSuiteLine(suite, input.plan.dry_run)) : ['  (none)']),
    'Top issues:',
    ...(issues.length > 0
      ? issues.map(
          (issue, index) =>
            `  ${index + 1}. [${issue.severity}] ${issue.suite_id}${issue.scenario_no != null ? ` #${issue.scenario_no}` : ''} ${issue.scenario}: ${issue.actual}`,
        )
      : ['  (none)']),
    `Evidence: ${input.evidence}`,
    scenarioTable(input.scenarios),
  ];
  if (input.plan.dry_run) {
    lines.push('Dry run: features were parsed and guards were evaluated. No browser was opened.');
  }
  if (input.plan.usage_error) lines.push(`Usage: ${input.plan.usage_error}`);
  if (input.plan.warnings.length > 0) {
    lines.push('Warnings:');
    for (const warning of input.plan.warnings) lines.push(`  - ${warning}`);
  }
  return `${lines.join('\n')}\n`;
}

export function runResult(plan: RunPlan, suites: SuiteRollup[], scenarios: ScenarioResult[] = []): RunStatus {
  if (!plan.will_execute && plan.result === 'BLOCKED') return 'BLOCKED';
  if (criticalFailureCount(scenarios) > 0) return 'UNSTABLE';
  const statuses = suites.map((suite) => suite.status).filter((status) => status !== 'PLANNED');
  const rolled = rollupStatuses(statuses);
  if (rolled === 'FAIL') return 'FAIL';
  if (rolled === 'BLOCKED') return 'BLOCKED';
  return 'PASS';
}

function formatSuiteLine(suite: SuiteRollup, dryRun: boolean): string {
  if (suite.status === 'PLANNED' || (dryRun && suite.status === 'PASS' && suite.pass === 0 && suite.total > 0)) {
    return `  ${suite.id} ${suite.title}: PLANNED  (${suite.total} scenarios)`;
  }
  if (suite.status === 'SKIPPED') return `  ${suite.id} ${suite.title}: SKIPPED  (${suite.reason || 'skipped'})`;
  if (suite.status === 'BLOCKED' && suite.pass === 0 && suite.total === 0) {
    return `  ${suite.id} ${suite.title}: BLOCKED  (${suite.reason || 'blocked'})`;
  }
  if (suite.status === 'BLOCKED' && suite.pass === 0 && !suite.reason.startsWith('Not started') && suite.total > 0 && dryRun) {
    return `  ${suite.id} ${suite.title}: BLOCKED  (${suite.reason || 'blocked'})`;
  }
  return `  ${suite.id} ${suite.title}: ${suite.status}  (${suite.pass}/${suite.total} pass)`;
}

function fromDisposition(suite: PlanSuite): SuiteRollup {
  if (suite.disposition === 'run') {
    return { id: suite.id, title: suite.title, status: 'PLANNED', pass: 0, total: suite.scenarios.length, reason: '' };
  }
  if (suite.disposition === 'skipped') {
    return { id: suite.id, title: suite.title, status: 'SKIPPED', pass: 0, total: suite.scenarios.length, reason: suite.reason };
  }
  return { id: suite.id, title: suite.title, status: 'BLOCKED', pass: 0, total: suite.scenarios.length, reason: suite.reason };
}

function bySeverity(a: SummaryIssue, b: SummaryIssue): number {
  return rank(a.severity) - rank(b.severity);
}

function rank(severity: string): number {
  const order = ['S1', 'S2', 'S3', 'S4'];
  const index = order.indexOf(severity);
  return index === -1 ? order.length : index;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

export function isPassingStatus(status: ScenarioStatus | string): boolean {
  return status === 'PASS' || status === 'FLAKY';
}
