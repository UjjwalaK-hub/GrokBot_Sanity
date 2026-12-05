import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isSuiteConfigured, readEnv } from '../config/env';
import { countsFrom, type ScenarioResult } from '../utils/health-verdict';
import { publishVerdict, resetVerdictMarker } from '../utils/publish-verdict';

type SuiteName = 'smoke' | 'sanity' | 'all';

type SummaryFile = {
  envName: string;
  configured: boolean;
  passed: number;
  criticalFailed: number;
  otherFailed: number;
  flaky: number;
  skipped: number;
  configGaps: number;
  results: ScenarioResult[];
};

function run(command: string, args: string[], extra: Record<string, string> = {}): number {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    env: { ...process.env, ...extra },
  });
  return result.status ?? 1;
}

function readSummary(file: string): SummaryFile | undefined {
  if (!fs.existsSync(file)) return undefined;
  return JSON.parse(fs.readFileSync(file, 'utf8')) as SummaryFile;
}

async function main(): Promise<void> {
  const suite = process.argv[2] as SuiteName;
  if (suite !== 'smoke' && suite !== 'sanity' && suite !== 'all') {
    console.error('Usage: tsx scripts/run-suite.ts <smoke|sanity|all>');
    process.exit(2);
  }

  const env = readEnv();
  resetVerdictMarker();
  if (!isSuiteConfigured(env)) {
    await publishVerdict({
      envName: env.envName,
      configured: false,
      passed: 0,
      criticalFailed: 0,
      otherFailed: 0,
      flaky: 0,
      skipped: 0,
      configGaps: 0,
    }, []);
    process.exit(2);
  }

  if (run('npx', ['bddgen']) !== 0) process.exit(1);

  if (suite === 'smoke') {
    process.exit(run('npx', ['playwright', 'test', '--project=smoke', '--max-failures=1', '--global-timeout=480000']));
  }
  if (suite === 'sanity') {
    process.exit(run('npx', ['playwright', 'test', '--project=sanity', '--global-timeout=720000']));
  }

  const smokeFile = path.join('reports', 'smoke-summary.json');
  const sanityFile = path.join('reports', 'sanity-summary.json');
  const smokeStatus = run(
    'npx',
    ['playwright', 'test', '--project=smoke', '--max-failures=1', '--global-timeout=480000'],
    { HEALTH_DEFER: '1', HEALTH_SUMMARY_FILE: smokeFile },
  );
  const smoke = readSummary(smokeFile);
  const smokeFailed = smokeStatus !== 0 || (smoke?.criticalFailed ?? 0) > 0 || (smoke?.otherFailed ?? 0) > 0;
  if (smokeFailed) {
    await publishVerdict({
      envName: smoke?.envName ?? env.envName,
      configured: true,
      passed: smoke?.passed ?? 0,
      criticalFailed: smoke?.criticalFailed ?? 1,
      otherFailed: smoke?.otherFailed ?? 0,
      flaky: smoke?.flaky ?? 0,
      skipped: smoke?.skipped ?? 0,
      configGaps: smoke?.configGaps ?? 0,
    }, smoke?.results ?? [], { force: true });
    console.log('Smoke failed. Sanity was not started.');
    process.exit(smokeStatus || 1);
  }

  const sanityStatus = run(
    'npx',
    ['playwright', 'test', '--project=sanity', '--global-timeout=720000'],
    { HEALTH_DEFER: '1', HEALTH_SUMMARY_FILE: sanityFile },
  );
  const sanity = readSummary(sanityFile);
  const results = [...(smoke?.results ?? []), ...(sanity?.results ?? [])];
  await publishVerdict(countsFrom(env.envName, true, results), results, { force: true });
  process.exit(sanityStatus);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
