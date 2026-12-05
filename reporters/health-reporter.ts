import fs from 'node:fs';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { isSuiteConfigured, readEnv } from '../config/env';
import { countsFrom, type ScenarioResult } from '../utils/health-verdict';
import { publishVerdict } from '../utils/publish-verdict';

function projectName(test: TestCase): string {
  return test.parent.project()?.name ?? '';
}

function isCritical(test: TestCase): boolean {
  if (test.tags.some((tag) => tag === '@smoke' || tag.endsWith('smoke'))) return true;
  return projectName(test) === 'smoke';
}

function detailOf(result: TestResult): string {
  const annotationText = result.annotations.map((annotation) => `${annotation.type} ${annotation.description ?? ''}`).join('\n');
  const errors = [result.error?.message ?? '', ...result.errors.map((error) => error.message ?? '')].join('\n');
  return `${annotationText}\n${errors}`;
}

function isConfigGap(result: TestResult): boolean {
  if (result.status !== 'skipped') return false;
  return /TEST_CLIENT_NAME|SIM_ACTIVITY_NAME/.test(detailOf(result));
}

class HealthReporter implements Reporter {
  private readonly attempts = new Map<string, { failed: boolean; result: ScenarioResult }>();

  onTestEnd(test: TestCase, result: TestResult): void {
    const previous = this.attempts.get(test.id);
    const failedBefore = previous?.failed ?? false;
    const failedNow = result.status === 'failed' || result.status === 'timedOut' || result.status === 'interrupted';
    const flaky = result.status === 'passed' && (failedBefore || result.retry > 0);
    this.attempts.set(test.id, {
      failed: failedNow || failedBefore,
      result: {
        title: test.title,
        project: projectName(test),
        status: result.status,
        critical: isCritical(test),
        flaky,
        configGap: isConfigGap(result),
        detail: detailOf(result).trim(),
      },
    });
  }

  async onEnd(_result: FullResult): Promise<{ status?: FullResult['status'] } | void> {
    if (process.argv.includes('--list')) return;
    const env = readEnv();
    const configured = isSuiteConfigured(env);
    const results = [...this.attempts.values()].map((attempt) => attempt.result);
    const counts = countsFrom(env.envName, configured, results);
    const summaryPath = process.env.HEALTH_SUMMARY_FILE ?? 'reports/health-summary.json';
    fs.mkdirSync('reports', { recursive: true });
    fs.writeFileSync(summaryPath, `${JSON.stringify({ ...counts, results }, null, 2)}\n`);
    const published = await publishVerdict(counts, results);
    if (published.state === 'HEALTHY') return;
    return { status: 'failed' };
  }
}

export default HealthReporter;
