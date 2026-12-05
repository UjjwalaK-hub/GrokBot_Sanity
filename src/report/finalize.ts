import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { dump } from 'js-yaml';
import type { RunStatus, ScenarioResult } from '../config/types';
import { loadEnv } from '../config/load-env';
import { evidenceDir, finalizedMarker } from '../config/paths';
import type { RunPlan } from '../plan/build-plan';
import { notifyRun } from '../notify/notify';
import { formatIstStamp } from '../time/ist';
import { appendRunLog, buildRunLogRow } from './run-log';
import { countScenarios, formatRunSummary, guardsLine, runResult, severityCounts, suiteRollups } from './summary';

export interface ResultsFile {
  dry_run: boolean;
  run_id: string;
  env: string;
  base_url: string;
  started_ist: string;
  duration_s: number;
  requester: string;
  selection: string;
  runner: 'playwright';
  result: RunStatus;
  counts: { suites: number; scenarios: number; pass: number; fail: number; flaky: number; blocked: number; skipped: number };
  severity: { S1: number; S2: number; S3: number; S4: number };
  guards: string;
  guard_results: RunPlan['guards'];
  warnings: string[];
  suites: ReturnType<typeof suiteRollups>;
  scenarios: ScenarioResult[];
  summary_text: string;
  evidence: string;
}

export async function finalizeRun(options: {
  root: string;
  plan: RunPlan;
  scenarios: ScenarioResult[];
  endedAt?: Date;
  appendLog?: boolean;
  notify?: boolean;
}): Promise<ResultsFile> {
  const endedAt = options.endedAt ?? new Date();
  const dir = evidenceDir(options.root, options.plan.run_id);
  const marker = finalizedMarker(options.root, options.plan.run_id);
  const jsonPath = join(dir, 'results.json');
  if (existsSync(marker) && existsSync(jsonPath)) {
    return JSON.parse(readFileSync(jsonPath, 'utf8')) as ResultsFile;
  }
  mkdirSync(dir, { recursive: true });
  const suites = suiteRollups(options.plan, options.scenarios);
  const counts = countScenarios(options.scenarios);
  const severity = severityCounts(options.plan.guards, options.scenarios);
  const evidence = `04_RESULTS/evidence/${options.plan.run_id}/`;
  const result = options.plan.dry_run ? options.plan.result : runResult(options.plan, suites, options.scenarios);
  const summary = formatRunSummary({
    plan: { ...options.plan, result },
    scenarios: options.scenarios,
    evidence,
    endedAt,
  });
  const file: ResultsFile = {
    dry_run: options.plan.dry_run,
    run_id: options.plan.run_id,
    env: options.plan.env_id,
    base_url: options.plan.base_url,
    started_ist: formatIstStamp(options.plan.started),
    duration_s: Math.max(0, Math.round((endedAt.getTime() - options.plan.started.getTime()) / 1000)),
    requester: options.plan.requester,
    selection: options.plan.selection,
    runner: 'playwright',
    result,
    counts: {
      suites: suites.length,
      scenarios: options.plan.dry_run ? options.plan.scenario_total : counts.total,
      pass: counts.pass,
      fail: counts.fail,
      flaky: counts.flaky,
      blocked: counts.blocked,
      skipped: counts.skipped,
    },
    severity,
    guards: guardsLine(options.plan.guards),
    guard_results: options.plan.guards,
    warnings: options.plan.warnings,
    suites,
    scenarios: options.scenarios,
    summary_text: summary,
    evidence,
  };
  writeFileSync(jsonPath, `${JSON.stringify(file, null, 2)}\n`);
  writeFileSync(join(dir, 'summary.txt'), summary);
  writeFileSync(
    join(dir, 'results.yaml'),
    dump({ run_id: file.run_id, result: file.result, scenarios: file.scenarios }, { noRefs: true, lineWidth: 120 }),
  );
  const latestJson = join(options.root, '04_RESULTS', 'latest-summary.json');
  mkdirSync(dirname(latestJson), { recursive: true });
  writeFileSync(latestJson, `${JSON.stringify(file, null, 2)}\n`);
  writeFileSync(join(options.root, '04_RESULTS', 'latest-summary.txt'), summary);
  writeFileSync(marker, file.run_id);

  if (options.appendLog ?? !options.plan.dry_run) {
    appendRunLog(
      join(options.root, '04_RESULTS', 'RUN-LOG.md'),
      buildRunLogRow({ plan: options.plan, scenarios: options.scenarios, evidence, severity, result }),
    );
  }

  if (options.notify ?? !options.plan.dry_run) {
    const targets = notifyTargets(options.root, options.plan.env_id);
    const notified = await notifyRun(
      {
        result,
        env: options.plan.env_id,
        runId: options.plan.run_id,
        summaryText: summary,
        slackChannel: targets.slackChannel,
        emailTo: targets.emailTo,
        evidence,
      },
      { notify: process.env.QA_NOTIFY ?? '', webhookUrl: process.env.SLACK_WEBHOOK_URL ?? '' },
    );
    if (notified.emailMessage) {
      writeFileSync(join(dir, 'notification-email.json'), `${JSON.stringify(notified.emailMessage, null, 2)}\n`);
    }
    const publicResult = { enabled: notified.enabled, slack: notified.slack, email: notified.email, slackError: notified.slackError };
    writeFileSync(join(dir, 'notification.json'), `${JSON.stringify(publicResult, null, 2)}\n`);
  }
  return file;
}

function notifyTargets(root: string, envId: string): { slackChannel: string; emailTo: string[] } {
  try {
    const env = loadEnv(root, envId);
    return { slackChannel: env.notifications.slack_channel, emailTo: env.notifications.email_to };
  } catch {
    return { slackChannel: '', emailTo: [] };
  }
}
