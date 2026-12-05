import fs from 'node:fs';
import path from 'node:path';
import { readEnv, reportLink } from '../config/env';
import {
  buildVerdict,
  formatReport,
  type ScenarioResult,
  type VerdictCounts,
} from './health-verdict';
import { postSlack, slackText } from './slack';

const markerPath = path.join('reports', '.verdict-printed');
const verdictJsonPath = path.join('reports', 'health-verdict.json');
const verdictTextPath = path.join('reports', 'health-verdict.txt');

export type PublishedVerdict = VerdictCounts & {
  line: string;
  state: string;
  report: string;
  results: ScenarioResult[];
  at: string;
};

function ensureReports(): void {
  fs.mkdirSync('reports', { recursive: true });
}

export function readPublishedVerdict(): Partial<PublishedVerdict> | undefined {
  if (!fs.existsSync(verdictJsonPath)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(verdictJsonPath, 'utf8')) as PublishedVerdict;
  } catch {
    return undefined;
  }
}

export async function publishVerdict(
  counts: VerdictCounts,
  results: ScenarioResult[],
  options?: { force?: boolean },
): Promise<PublishedVerdict> {
  const verdict = buildVerdict(counts);
  const env = readEnv();
  const published: PublishedVerdict = {
    ...counts,
    ...verdict,
    report: reportLink(env),
    results,
    at: new Date().toISOString(),
  };
  ensureReports();
  fs.writeFileSync(verdictJsonPath, `${JSON.stringify(published, null, 2)}\n`);
  fs.writeFileSync(verdictTextPath, `${verdict.line}\n`);
  const deferred = process.env.HEALTH_DEFER === '1';
  if (!options?.force && (deferred || fs.existsSync(markerPath))) {
    return published;
  }
  const body = formatReport(verdict, counts, results);
  console.log(`\n${body}\n`);
  fs.writeFileSync(markerPath, `${verdict.line}\n`);
  const countsLine = `Passed: ${counts.passed}  Failed: ${counts.criticalFailed + counts.otherFailed}  Flaky: ${counts.flaky}  Skipped: ${counts.skipped}`;
  const slack = await postSlack(env.slackWebhookUrl, slackText(verdict.line, countsLine, published.report));
  console.log(slack.posted ? 'Slack notification sent.' : `Slack notification skipped (${slack.reason}).`);
  return published;
}

export function resetVerdictMarker(): void {
  ensureReports();
  fs.rmSync(markerPath, { force: true });
}

export async function noteCleanupFailure(entityCount: number, names: string[]): Promise<void> {
  const previous = readPublishedVerdict();
  const env = readEnv();
  const counts: VerdictCounts = {
    envName: previous?.envName ?? env.envName,
    configured: previous?.configured ?? true,
    passed: previous?.passed ?? 0,
    criticalFailed: previous?.criticalFailed ?? 0,
    otherFailed: previous?.otherFailed ?? 0,
    flaky: previous?.flaky ?? 0,
    skipped: previous?.skipped ?? 0,
    configGaps: previous?.configGaps ?? 0,
    cleanupFailed: entityCount,
  };
  const next = buildVerdict(counts);
  const previousLine = previous?.line;
  await publishVerdict(counts, previous?.results ?? [], { force: next.line !== previousLine });
  if (names.length > 0) {
    console.error(`Cleanup could not archive: ${names.join(', ')}`);
  }
}
