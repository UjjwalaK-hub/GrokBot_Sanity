import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './config/paths';
import { finalizeRun, type ResultsFile } from './report/finalize';
import { appendRunLog, buildRunLogRow } from './report/run-log';
import { buildPlan, type RunPlan } from './plan/build-plan';
import { writeStoredPlan } from './plan/store';

interface Flags {
  command: string;
  env?: string;
  selection?: string;
  requester?: string;
  summary?: string;
  headed: boolean;
  dryRun: boolean;
}

function main(): Promise<void> {
  return run(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(message);
      process.exitCode = 1;
    },
  );
}

async function run(argv: string[]): Promise<number> {
  const flags = parseArgs(argv);
  if (flags.command === 'help' || flags.command === '--help' || flags.command === '-h') {
    console.log(helpText());
    return 0;
  }
  const root = repoRoot();
  if (flags.command === 'append-run-log') {
    if (!flags.summary) {
      console.error('append-run-log needs --summary path/to/results.json');
      return 2;
    }
    const results = JSON.parse(readFileSync(flags.summary, 'utf8')) as ResultsFile;
    if (results.dry_run) {
      console.log('Dry-run summaries are not appended to RUN-LOG.md');
      return 0;
    }
    const appended = appendRunLog(
      join(root, '04_RESULTS', 'RUN-LOG.md'),
      buildRunLogRow({
        plan: planFromResults(results),
        scenarios: results.scenarios,
        evidence: results.evidence,
        severity: results.severity,
        result: results.result,
      }),
    );
    console.log(appended.appended ? `Appended ${results.run_id}` : `Already logged ${results.run_id}`);
    return 0;
  }
  if (flags.command === 'report') {
    const summary = join(root, '04_RESULTS', 'latest-summary.txt');
    try {
      console.log(readFileSync(summary, 'utf8'));
    } catch {
      console.log('No summary yet. Run npm run test:all first.');
    }
    console.log('HTML report: playwright-report/index.html');
    console.log('Open it with: npx playwright show-report');
    return 0;
  }
  if (flags.command === 'auth') {
    const { runAuthCli } = await import('./auth/login-flow');
    return runAuthCli({ root, envId: resolveEnv(flags), headed: flags.headed });
  }
  applyLegacyCredentialAliases();
  const dryRun = flags.command === 'dry-run' || flags.dryRun;
  const envId = resolveEnv(flags);
  const selection = flags.selection ?? '';
  if (!envId) {
    console.error('ENV is required (preprod or prod). Example: ENV=preprod npm run qa -- --selection smoke');
    return 2;
  }
  if (!selection) {
    console.error('--selection is required. Use smoke, prod_health, full_preprod, all, a suite id, or a @tag.');
    return 2;
  }
  const requester = flags.requester || process.env.QA_REQUESTER || 'local';
  const plan = buildPlan({
    root,
    envId,
    selection,
    requester,
    dryRun,
    checkSecrets: !dryRun,
  });
  writeStoredPlan(root, plan);
  if (dryRun || !plan.will_execute) {
    const file = await finalizeRun({ root, plan, scenarios: [], appendLog: false, notify: false });
    console.log(file.summary_text);
    if (plan.usage_error) return 2;
    return file.result === 'PASS' ? 0 : 1;
  }
  const bddgen = join(root, 'node_modules', '.bin', 'bddgen');
  const playwright = join(root, 'node_modules', '.bin', 'playwright');
  const env = { ...process.env, ENV: envId, QA_SELECTION: selection, QA_RUN_ID: plan.run_id, QA_REQUESTER: requester };
  const generated = await runCommand(bddgen, [], root, env);
  if (generated !== 0) return generated;
  const tested = await runCommand(playwright, ['test'], root, env);
  const summaryPath = join(root, '04_RESULTS', 'latest-summary.json');
  if (!exists(summaryPath)) {
    const crashed = await finalizeRun({
      root,
      plan: { ...plan, dry_run: false, result: 'FAIL', will_execute: false, block_reason: 'Playwright exited before writing a summary' },
      scenarios: [],
      appendLog: true,
      notify: true,
    });
    console.log(crashed.summary_text);
    return 1;
  }
  const results = JSON.parse(readFileSync(summaryPath, 'utf8')) as ResultsFile;
  console.log(`Summary: ${summaryPath}`);
  return results.result === 'PASS' && tested === 0 ? 0 : 1;
}

function applyLegacyCredentialAliases(): void {
  const pairs: [string, string][] = [
    ['QA_PREPROD_ADMIN_USER', 'QA_PREPROD_USER'],
    ['QA_PREPROD_ADMIN_PASSWORD', 'QA_PREPROD_PASSWORD'],
    ['QA_PROD_ADMIN_USER', 'QA_PROD_USER'],
    ['QA_PROD_ADMIN_PASSWORD', 'QA_PROD_PASSWORD'],
  ];
  for (const [target, legacy] of pairs) {
    if (!process.env[target] && process.env[legacy]) process.env[target] = process.env[legacy];
  }
}

function resolveEnv(flags: Flags): string {
  return (flags.env || process.env.ENV || process.env.QA_ENV || '').trim().toLowerCase();
}

function exists(file: string): boolean {
  try {
    readFileSync(file);
    return true;
  } catch {
    return false;
  }
}

function runCommand(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

function planFromResults(results: ResultsFile): RunPlan {
  return {
    run_id: results.run_id,
    started: parseStarted(results.started_ist),
    env_id: results.env,
    base_url: results.base_url,
    selection: results.selection,
    requester: results.requester,
    dry_run: results.dry_run,
    result: results.result,
    will_execute: false,
    usage_error: null,
    block_reason: null,
    suites: results.suites.map((suite) => ({
      id: suite.id,
      title: suite.title,
      file: '',
      mode: 'read-only',
      priority: 'P1',
      owner: '',
      timeout_min: 0,
      stop_on_s1: true,
      disposition: suite.status === 'SKIPPED' ? 'skipped' : suite.status === 'BLOCKED' ? 'blocked' : 'run',
      reason: suite.reason,
      reason_code: null,
      scenarios: [],
      tags: [],
    })),
    guards: results.guard_results,
    warnings: results.warnings,
    features: [],
    todo_lines: {},
    scenario_total: results.counts.scenarios,
  };
}

function parseStarted(stamp: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}) IST$/.exec(stamp);
  if (!match) return new Date();
  const [, year, month, day, hour, minute] = match;
  // IST is UTC+05:30.
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour) - 5, Number(minute) - 30));
}

export function parseArgs(argv: string[]): Flags {
  const [command = 'help', ...rest] = argv;
  const flags: Flags = { command, headed: false, dryRun: false };
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index] ?? '';
    if (arg === '--headed') flags.headed = true;
    else if (arg === '--dry-run') flags.dryRun = true;
    else if (arg === '--env') flags.env = rest[++index];
    else if (arg.startsWith('--env=')) flags.env = arg.slice('--env='.length);
    else if (arg === '--selection' || arg === '--select') flags.selection = rest[++index];
    else if (arg.startsWith('--selection=')) flags.selection = arg.slice('--selection='.length);
    else if (arg === '--requester') flags.requester = rest[++index];
    else if (arg.startsWith('--requester=')) flags.requester = arg.slice('--requester='.length);
    else if (arg === '--summary') flags.summary = rest[++index];
    else if (arg.startsWith('--summary=')) flags.summary = arg.slice('--summary='.length);
    else if (arg === '--help' || arg === '-h') flags.command = 'help';
    else throw new Error(`Unknown argument ${arg}\n${helpText()}`);
  }
  return flags;
}

function helpText(): string {
  return [
    'BTS Studio QA sanity runner',
    '',
    '  ENV=preprod npm run qa -- --selection smoke',
    '  ENV=prod npm run qa -- --selection prod_health',
    '  npm run dry-run',
    '  npm run auth:preprod',
    '',
    'Commands: run | dry-run | auth | report | append-run-log',
    '  npm run test:smoke | test:sanity | test:all',
    '  --env preprod|prod       overrides ENV and QA_ENV',
    '  --selection <name>       smoke | prod_health | full_preprod | all | SAN-001 | @smoke',
    '  --requester <name>       who asked (default QA_REQUESTER or local)',
    '  --dry-run                parse features and run guards, no browser',
    '  --headed                 show the browser for auth',
    '  --summary <results.json> append-run-log input',
  ].join('\n');
}

void main();
