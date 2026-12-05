import { readFileSync } from 'node:fs';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import type { ScenarioResult, ScenarioStatus, Severity } from '../config/types';
import { repoRoot } from '../config/paths';
import { readStoredPlan } from '../plan/store';
import { finalizeRun } from '../report/finalize';
import { guardG9 } from '../guards/guards';
import { leftoverRecords } from '../runtime/qa-context';
import { classifyRetry } from '../verdict/flaky';

class QaReporter implements Reporter {
  private scenarios = new Map<string, ScenarioResult>();

  onTestEnd(test: TestCase, result: TestResult): void {
    const scenario = readAttachment(result) ?? synthesize(test, result);
    const classified = classifyRetry({
      status: result.status === 'passed' || result.status === 'failed' || result.status === 'timedOut' || result.status === 'skipped' || result.status === 'interrupted' ? result.status : 'failed',
      retry: result.retry,
      blocked: scenario.status === 'BLOCKED',
    });
    if (classified === 'FLAKY') {
      scenario.status = 'FLAKY';
      scenario.severity = null;
      scenario.notes = [scenario.notes, 'FLAKY: passed on the single retry.'].filter(Boolean).join(' ');
    }
    this.scenarios.set(test.id, scenario);
  }

  async onEnd(): Promise<void> {
    const root = repoRoot();
    const plan = readStoredPlan(root);
    if (!plan) return;
    const scenarios = [...this.scenarios.values()].sort((a, b) => a.scenario_no - b.scenario_no || a.suite_id.localeCompare(b.suite_id));
    if (plan.env_id === 'preprod') {
      const leftovers = leftoverRecords(root, plan.run_id);
      const g9 = guardG9(leftovers);
      plan.guards.push(g9);
      if (g9.status === 'WARN') plan.warnings.push(g9.message);
    }
    const file = await finalizeRun({ root, plan, scenarios, appendLog: true, notify: true });
    console.log(file.summary_text);
  }
}

function readAttachment(result: TestResult): ScenarioResult | null {
  const attachment = result.attachments.find((item) => item.name === 'qa-result');
  try {
    if (attachment?.body) return JSON.parse(attachment.body.toString('utf8')) as ScenarioResult;
    if (attachment?.path) return JSON.parse(readFileSync(attachment.path, 'utf8')) as ScenarioResult;
  } catch {
    return null;
  }
  return null;
}

function synthesize(test: TestCase, result: TestResult): ScenarioResult {
  const status: ScenarioStatus = result.status === 'skipped' ? 'SKIPPED' : result.status === 'passed' ? 'PASS' : 'FAIL';
  const message = result.error?.message ?? result.errors[0]?.message ?? '';
  const blocked = message.startsWith('BLOCKED ');
  return {
    run_id: process.env.QA_RUN_ID ?? '',
    suite_id: /((?:SMK|SAN|PRD)-\d+)/.exec(test.location.file)?.[1] ?? 'UNKNOWN',
    scenario_no: 0,
    scenario: test.title,
    example_row: null,
    env: process.env.ENV ?? process.env.QA_ENV ?? '',
    status: blocked ? 'BLOCKED' : status,
    severity: status === 'FAIL' || blocked ? ('S2' as Severity) : null,
    failed_step: status === 'PASS' || status === 'SKIPPED' ? null : test.title,
    expected: null,
    actual: message.slice(0, 500) || null,
    reason_code: blocked ? 'BLOCKED' : status === 'FAIL' ? 'ASSERTION' : null,
    console_errors: 0,
    network_failures: [],
    evidence: '',
    duration_s: Math.round(result.duration / 1000),
    notes: result.status === 'skipped' ? (result.error?.message ?? 'skipped') : '',
  };
}

export default QaReporter;
