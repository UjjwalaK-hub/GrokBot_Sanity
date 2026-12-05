import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import type { DataTag, EnvConfig, ScenarioResult, ScenarioStatus, Severity } from '../config/types';
import { loadEnv } from '../config/load-env';
import { abortPath, evidenceDir, recordsPath, repoRoot } from '../config/paths';
import { isRealNotificationSend } from '../guards/classify';
import { guardG3Navigation, guardG6, guardG7, guardProdWrite } from '../guards/guards';
import { LOCATORS, requireConfirmed } from '../pages/locators';
import { runCleanup } from './cleanup';
import { forgetEntity, readLedger, rememberEntity } from './ledger';
import { entityName, nameStamp } from './names';
import { writesDisabledMessage } from './safety';
import type { GuardResult } from '../guards/types';
import { hasTestDataPrefix } from '../guards/records';
import { redact } from '../guards/secrets';
import { isHttpUrl, stripSensitiveUrl, urlPath } from '../guards/urls';
import { readStoredPlan } from '../plan/store';
import { formatIstStamp } from '../time/ist';
import { deleteStorageState } from '../auth/login-flow';
import { interpolate } from './dates';
import { isQaError, QaAssertionError, QaBlockedError, type QaFailureDetail } from './errors';
import { maskPasswordFields } from './mask';
import type { StepKind } from '../gherkin/parse';

interface CurrentStep {
  text: string;
  keyword: string;
  kind: StepKind;
  todo: boolean;
  line: number;
}

interface NetworkHit {
  method: string;
  url: string;
  path: string;
  status: number;
  resourceType: string;
  error?: string;
}

export class QaContext {
  readonly root = repoRoot();
  readonly env: EnvConfig;
  readonly other: EnvConfig | null;
  readonly runId: string;
  suiteId = '';
  scenarioNo = 1;
  exampleRow: number | null = null;
  scenarioName = '';
  stopOnS1 = true;
  private timeoutMin = 20;
  private started = Date.now();
  private kind: StepKind = 'given';
  private stepNo = 0;
  private current: CurrentStep | null = null;
  private seenDocument = false;
  private navigationBlock: GuardResult | null = null;
  private writeBlock: GuardResult | null = null;
  private todoLines = new Set<number>();
  private forced: QaFailureDetail | null = null;
  private skipNote = '';
  readonly notes: string[] = [];
  private readonly declaredSeverity: Severity | null;
  readonly consoleErrors: string[] = [];
  readonly networkHits: NetworkHit[] = [];
  readonly urls: string[] = [];
  private shotCount = 0;

  private constructor(
    private readonly page: Page,
    private readonly testInfo: TestInfo,
    env: EnvConfig,
    other: EnvConfig | null,
    runId: string,
  ) {
    this.env = env;
    this.other = other;
    this.runId = runId;
    const tag = testInfo.tags.find((item) => /^@?S[1-4]$/.test(item));
    this.declaredSeverity = tag ? (tag.replace('@', '') as Severity) : null;
  }

  static async create(page: Page, testInfo: TestInfo): Promise<QaContext> {
    const root = repoRoot();
    const storedEarly = readStoredPlan(root);
    const envId = (storedEarly?.env_id || process.env.ENV || process.env.QA_ENV || 'preprod').toLowerCase();
    const env = loadEnv(root, envId === 'prod' ? 'prod' : 'preprod');
    let other: EnvConfig | null = null;
    try {
      other = loadEnv(root, env.env_id === 'prod' ? 'preprod' : 'prod');
    } catch {
      other = null;
    }
    const stored = readStoredPlan(root);
    const runId = stored?.run_id || process.env.QA_RUN_ID || `RUN-LOCAL-${env.env_id.toUpperCase()}`;
    const qa = new QaContext(page, testInfo, env, other, runId);
    qa.bindFromPlan(stored, testInfo);
    page.setDefaultTimeout(env.timeouts_ms.action);
    page.setDefaultNavigationTimeout(env.timeouts_ms.navigation);
    await qa.watchPage(page);
    page.context().on('page', (popup) => {
      void qa.watchPage(popup);
    });
    return qa;
  }

  interpolate(text: string): string {
    return interpolate(text, this.runId, this.suiteId);
  }

  keywordKind(keyword: string): StepKind {
    const word = keyword.trim().toLowerCase();
    if (word === 'given' || word === 'when' || word === 'then') this.kind = word;
    return this.kind;
  }

  async beforeStep(input: { text: string; keyword: string; line: number }): Promise<void> {
    const kind = this.keywordKind(input.keyword);
    this.stepNo += 1;
    const text = this.interpolate(input.text);
    this.current = { text, keyword: input.keyword, kind, todo: this.todoLines.has(input.line), line: input.line };
    this.assertSuiteTime();
    if (isRealNotificationSend(text)) {
      await this.throwBlocked({
        status: 'BLOCKED',
        reasonCode: 'GUARD-G6',
        severity: 'S1',
        message: 'Notifications are never sent to real users',
        expected: 'no send or invite of a notification',
        actual: text,
        stopRun: true,
      });
    }
    const g6 = guardG6(this.env, kind, text, this.suiteId);
    this.logGuard(g6, 'PRE-STEP');
    if (g6.status === 'BLOCK') await this.throwBlocked(fromGuard(g6));
    const g7 = guardG7(this.env, { text, table: [] }, this.suiteId);
    this.logGuard(g7, 'PRE-STEP');
    if (g7.status === 'BLOCK') await this.throwBlocked(fromGuard(g7));
    if (g7.status === 'WARN') this.notes.push(g7.message);
    await this.assertClear();
  }

  async afterStep(): Promise<void> {
    await this.assertClear();
    if (this.current?.kind === 'then' && this.env.evidence.screenshot_on_then) {
      await this.capture('PASS');
    }
  }

  async assertClear(): Promise<void> {
    if (this.navigationBlock) await this.throwBlocked(fromGuard(this.navigationBlock));
    if (this.writeBlock) await this.throwBlocked(fromGuard(this.writeBlock));
  }

  async enforcePrefix(values: string[]): Promise<void> {
    if (this.env.env_id !== 'preprod' || this.env.read_only) return;
    const prefix = this.env.test_data.prefix;
    const bad = values.filter((value) => value.length > 0 && !hasTestDataPrefix(value, prefix));
    if (bad.length === 0) return;
    await this.throwBlocked({
      status: 'BLOCKED',
      reasonCode: 'GUARD-G7',
      severity: 'S2',
      message: `Test data must start with ${prefix}: ${bad.join(', ')}`,
      expected: `values start with ${prefix}`,
      actual: bad.join(', '),
      stopRun: false,
    });
  }

  trackCreated(name: string): void {
    const records = readRecords(this.root, this.runId);
    if (!records.created.includes(name)) records.created.push(name);
    writeRecords(this.root, this.runId, records);
  }

  trackDeleted(name: string): void {
    const records = readRecords(this.root, this.runId);
    if (!records.deleted.includes(name)) records.deleted.push(name);
    writeRecords(this.root, this.runId, records);
  }

  assertWritesAllowed(): void {
    if (!this.env.safety.writes_disabled) return;
    throw new QaBlockedError({
      status: 'BLOCKED',
      reasonCode: 'READ-ONLY',
      severity: 'S2',
      message: writesDisabledMessage(this.env),
      stopRun: false,
    });
  }

  forceStatus(detail: QaFailureDetail): void {
    this.forced = detail;
    this.testInfo.annotations.push(
      { type: 'qa-status', description: detail.status },
      { type: 'qa-reason', description: detail.reasonCode },
    );
  }

  trackNewEntity(kind: string): string {
    const tag = this.dataTag();
    const name = entityName(tag);
    this.trackCreated(name);
    rememberEntity(this.root, { name, tag, kind, runId: this.runId, createdAt: new Date().toISOString() });
    return name;
  }

  async cleanupCreated(): Promise<void> {
    const mine = readLedger(this.root).filter((entry) => entry.runId === this.runId);
    const report = await runCleanup({
      ledger: mine,
      visible: [],
      currentStamp: nameStamp(),
      archive: async (name) => {
        requireConfirmed(LOCATORS.archiveOrDelete);
        this.trackDeleted(name);
        forgetEntity(this.root, name);
      },
    });
    if (report.failed.length > 0) {
      this.notes.push(`Teardown ran for ${report.attempted} record(s); archive did not complete`);
    }
  }

  invalidateSession(): void {
    deleteStorageState(this.env.auth.storage_state_path);
  }

  appFailures(predicate: (hit: NetworkHit) => boolean): string[] {
    return this.networkHits.filter(predicate).map((hit) => formatHit(hit));
  }

  async failOrBlock(expected: string, severity: Severity = 'S3'): Promise<void> {
    await this.capture(this.blockedKind() ? 'BLOCKED' : 'FAIL');
    const actual = 'the check did not pass';
    if (this.blockedKind()) {
      return this.throwBlocked({
        status: 'BLOCKED',
        reasonCode: this.current?.todo ? 'ASSUMPTION' : 'PRECONDITION',
        severity: this.current?.todo ? 'S2' : severity,
        message: expected,
        expected,
        actual,
        stopRun: severity === 'S1',
      });
    }
    throw new QaAssertionError({
      status: 'FAIL',
      reasonCode: 'ASSERTION',
      severity,
      message: expected,
      expected,
      actual,
    });
  }

  async adopt(error: QaBlockedError): Promise<never> {
    return this.throwBlocked(error.detail);
  }

  async failFromUnknown(error: unknown, expected: string, severity: Severity): Promise<never> {
    if (isQaError(error)) throw error;
    const actual = trimError(error);
    const timeout = /timeout/i.test(actual);
    const blockedKind = this.blockedKind();
    await this.capture(blockedKind ? 'BLOCKED' : 'FAIL');
    if (blockedKind) {
      return this.throwBlocked({
        status: 'BLOCKED',
        reasonCode: this.current?.todo ? 'ASSUMPTION' : timeout ? 'TIMEOUT' : 'PRECONDITION',
        severity: this.current?.todo ? 'S2' : severity,
        message: expected,
        expected,
        actual,
        stopRun: false,
      });
    }
    throw new QaAssertionError({
      status: 'FAIL',
      reasonCode: timeout ? 'TIMEOUT' : 'ASSERTION',
      severity,
      message: expected,
      expected,
      actual,
    });
  }

  noteSkip(reason: string): void {
    this.skipNote = reason;
    this.forced = {
      status: 'BLOCKED',
      reasonCode: 'SKIPPED',
      severity: 'S4',
      message: reason,
    };
  }

  async finalize(): Promise<void> {
    this.applyAutomaticFindings();
    const result = this.toScenarioResult();
    const body = Buffer.from(JSON.stringify(result));
    if (result.status === 'FAIL' && this.testInfo.tags.includes('@smoke')) {
      mkdirSync(join(this.root, '.qa'), { recursive: true });
      writeFileSync(abortPath(this.root), JSON.stringify({ runId: this.runId, reason: result.actual ?? 'smoke failure' }));
    }
    await this.testInfo.attach('qa-result', { body, contentType: 'application/json' });
    await this.testInfo.attach('console.json', {
      body: Buffer.from(JSON.stringify(this.consoleErrors, null, 2)),
      contentType: 'application/json',
    });
    await this.testInfo.attach('network.json', {
      body: Buffer.from(JSON.stringify(this.networkHits, null, 2)),
      contentType: 'application/json',
    });
    if ((result.status === 'FAIL' || result.status === 'BLOCKED') && this.env.evidence.screenshot_on_failure) {
      await this.capture(result.status);
    }
  }

  private dataTag(): DataTag {
    const tags = this.testInfo.tags;
    if (tags.includes('@orchestration')) return 'orchestration';
    if (tags.includes('@sanity')) return 'sanity';
    return 'smoke';
  }

  private bindFromPlan(stored: ReturnType<typeof readStoredPlan>, testInfo: TestInfo): void {
    const title = testInfo.title;
    const suites = stored?.suites ?? [];
    for (const suite of suites) {
      const match = suite.scenarios.find((scenario) => scenario.title === title);
      if (!match) continue;
      this.suiteId = suite.id;
      this.scenarioNo = match.scenario_no;
      this.exampleRow = match.example_row;
      this.scenarioName = match.name;
      this.stopOnS1 = suite.stop_on_s1;
      this.timeoutMin = suite.timeout_min;
      for (const line of stored?.todo_lines[suite.id] ?? []) this.todoLines.add(line);
      return;
    }
    const file = testInfo.file ?? '';
    const fromFile = /((?:SMK|SAN|PRD)-\d+)/.exec(file);
    this.suiteId = fromFile?.[1] ?? 'UNKNOWN';
    this.scenarioName = title;
  }

  private assertSuiteTime(): void {
    const key = `qa-suite-start:${this.runId}:${this.suiteId}`;
    const raw = process.env[key];
    const started = raw ? Number(raw) : Date.now();
    if (!raw) process.env[key] = String(started);
    if (Date.now() - started > this.timeoutMin * 60_000) {
      throw new QaBlockedError({
        status: 'BLOCKED',
        reasonCode: 'TIMEOUT',
        severity: 'S2',
        message: `${this.suiteId} exceeded ${this.timeoutMin} minutes`,
        stopRun: false,
      });
    }
  }

  private async watchPage(page: Page): Promise<void> {
    page.on('console', (message) => {
      if (message.type() !== 'error' || !this.env.evidence.capture_console) return;
      const text = message.text();
      if (matchesAny(text, this.env.ignore_console_patterns)) return;
      this.consoleErrors.push(redact(text, secretValues()));
    });
    page.on('pageerror', (error) => {
      if (!this.env.evidence.capture_console) return;
      const text = error.message;
      if (matchesAny(text, this.env.ignore_console_patterns)) return;
      this.consoleErrors.push(redact(text, secretValues()));
    });
    page.on('response', (response) => {
      if (!this.env.evidence.capture_network_failures || response.status() < 400) return;
      const url = response.url();
      if (matchesAny(url, this.env.ignore_network_patterns)) return;
      this.networkHits.push({
        method: response.request().method(),
        url: stripSensitiveUrl(url),
        path: urlPath(url),
        status: response.status(),
        resourceType: response.request().resourceType(),
      });
    });
    page.on('requestfailed', (request) => {
      const failure = request.failure()?.errorText ?? 'failed';
      if (failure.includes('ERR_BLOCKED_BY_CLIENT')) return;
      const url = request.url();
      if (!isHttpUrl(url) || matchesAny(url, this.env.ignore_network_patterns)) return;
      this.networkHits.push({
        method: request.method(),
        url: stripSensitiveUrl(url),
        path: urlPath(url),
        status: 0,
        resourceType: request.resourceType(),
        error: failure,
      });
    });
    page.on('framenavigated', (frame) => {
      if (frame !== page.mainFrame() || !isHttpUrl(frame.url())) return;
      this.urls.push(stripSensitiveUrl(frame.url()));
      const result = guardG3Navigation(this.env, this.other, {
        url: frame.url(),
        isFirstDocument: false,
        resourceType: 'document',
      });
      this.logGuard(result, 'ON-URL-CHANGE', true);
      if (result.status === 'BLOCK') this.navigationBlock = result;
    });
    await page.route('**/*', async (route) => {
      const request = route.request();
      const url = request.url();
      if (request.resourceType() === 'document' && isHttpUrl(url)) {
        const isFirst = !this.seenDocument;
        this.seenDocument = true;
        const result = guardG3Navigation(this.env, this.other, { url, isFirstDocument: isFirst, resourceType: 'document' });
        this.logGuard(result, 'ON-URL-CHANGE', true);
        if (result.status === 'BLOCK') {
          this.navigationBlock = result;
          await route.abort('blockedbyclient');
          return;
        }
      }
      const write = guardProdWrite(this.env, request.method(), url);
      if (write) {
        this.writeBlock = write;
        this.logGuard(write, 'ON-URL-CHANGE');
        await route.abort('blockedbyclient');
        return;
      }
      await route.continue();
    });
  }

  private applyAutomaticFindings(): void {
    if (this.forced || this.skipNote) return;
    const appHost = safeHost(this.env.base_url);
    const app5xx = this.networkHits.filter((hit) => hit.status >= 500 && safeHost(hit.url) === appHost);
    if (app5xx.length > 0) {
      this.forced = {
        status: 'FAIL',
        reasonCode: 'APP-ERROR',
        severity: 'S2',
        message: 'Application host returned 5xx',
        expected: 'no 5xx on the application host',
        actual: app5xx.map(formatHit).join('; '),
      };
    }
    if (this.consoleErrors.length > 20) this.notes.push('W4: more than 20 console errors in this scenario');
  }

  private toScenarioResult(): ScenarioResult {
    const errorDetail = this.forced ?? errorDetailFromTest(this.testInfo);
    const status: ScenarioStatus = this.skipNote ? 'SKIPPED' : (errorDetail?.status ?? 'PASS');
    const failed = status === 'FAIL' || status === 'BLOCKED';
    return {
      run_id: this.runId,
      suite_id: this.suiteId,
      scenario_no: this.scenarioNo,
      scenario: this.scenarioName || this.testInfo.title,
      example_row: this.exampleRow,
      env: this.env.env_id,
      status,
      severity: this.declaredSeverity ?? (failed ? (errorDetail?.severity ?? 'S3') : null),
      failed_step: failed ? (this.current ? `${this.current.keyword} ${this.current.text}` : null) : null,
      expected: failed ? (errorDetail?.expected ?? null) : null,
      actual: failed ? (errorDetail?.actual ?? errorDetail?.message ?? null) : null,
      reason_code: status === 'SKIPPED' ? null : (errorDetail?.reasonCode ?? null),
      console_errors: this.consoleErrors.length,
      network_failures: this.networkHits.map(formatHit),
      evidence: `04_RESULTS/evidence/${this.runId}/${this.suiteId}/`,
      duration_s: Math.max(0, Math.round((Date.now() - this.started) / 1000)),
      notes: [this.skipNote, ...this.notes].filter(Boolean).join(' '),
    };
  }

  private blockedKind(): boolean {
    return Boolean(this.current?.todo || this.current?.kind === 'given');
  }

  private async throwBlocked(detail: QaFailureDetail): Promise<never> {
    this.forced = detail;
    this.testInfo.annotations.push({ type: 'qa-status', description: 'BLOCKED' }, { type: 'qa-reason', description: detail.reasonCode }, { type: 'qa-severity', description: detail.severity });
    if (detail.stopRun || (detail.severity === 'S1' && this.stopOnS1)) {
      mkdirSync(join(this.root, '.qa'), { recursive: true });
      writeFileSync(abortPath(this.root), JSON.stringify({ runId: this.runId, reason: detail.message }));
    }
    await this.capture('BLOCKED');
    throw new QaBlockedError(detail);
  }

  private async capture(status: string): Promise<void> {
    this.shotCount += 1;
    const dir = join(evidenceDir(this.root, this.runId), this.suiteId || 'run');
    mkdirSync(dir, { recursive: true });
    const name = `${this.scenarioNo}_${this.stepNo || this.shotCount}_${status}.png`;
    const file = join(dir, name);
    try {
      await maskPasswordFields(this.page);
      await this.page.screenshot({ path: file, fullPage: this.env.evidence.full_page });
      await this.testInfo.attach(name, { path: file, contentType: 'image/png' });
    } catch {
      // The page can already be closed after a crash. The status is still recorded.
    }
  }

  private logGuard(result: GuardResult, checkpoint: string, force = false): void {
    if (!force && result.status === 'PASS') return;
    const line = `${formatIstStamp(new Date())} | ${this.runId} | ${checkpoint} | ${result.id} | ${this.suiteId}#${this.scenarioNo} step ${this.stepNo} | ${result.status} | ${result.message}`;
    const file = join(evidenceDir(this.root, this.runId), 'urls.log');
    mkdirSync(evidenceDir(this.root, this.runId), { recursive: true });
    appendFileSync(file, `${line}\n`);
  }
}

export function aborted(root: string): boolean {
  return existsSync(abortPath(root));
}

function fromGuard(result: GuardResult): QaFailureDetail {
  return {
    status: 'BLOCKED',
    reasonCode: `GUARD-${result.id}`,
    severity: result.severity ?? 'S1',
    message: result.message,
    expected: 'guard passes',
    actual: result.message,
    stopRun: result.stopRun,
  };
}

function formatHit(hit: NetworkHit): string {
  if (hit.status === 0) return `${hit.method} ${hit.path} failed`;
  return `${hit.method} ${hit.path} ${hit.status}`;
}

function matchesAny(value: string, patterns: string[]): boolean {
  return patterns.some((pattern) => {
    try {
      return new RegExp(pattern).test(value);
    } catch {
      return false;
    }
  });
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function secretValues(): string[] {
  return Object.entries(process.env)
    .filter(([key, value]) => /PASSWORD|SECRET|TOKEN/i.test(key) && value)
    .map(([, value]) => value ?? '');
}

function trimError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return redact(message, secretValues()).slice(0, 500);
}

function errorDetailFromTest(testInfo: TestInfo): QaFailureDetail | null {
  const error = testInfo.errors[0];
  if (!error?.message) return null;
  if (error.message.startsWith('BLOCKED ')) {
    return { status: 'BLOCKED', reasonCode: 'BLOCKED', severity: 'S2', message: error.message.slice(0, 500) };
  }
  return { status: 'FAIL', reasonCode: 'ASSERTION', severity: 'S3', message: error.message.slice(0, 500), actual: error.message.slice(0, 500) };
}

interface RecordFile {
  created: string[];
  deleted: string[];
}

function readRecords(root: string, runId: string): RecordFile {
  try {
    return JSON.parse(readFileSync(recordsPath(root, runId), 'utf8')) as RecordFile;
  } catch {
    return { created: [], deleted: [] };
  }
}

function writeRecords(root: string, runId: string, records: RecordFile): void {
  mkdirSync(join(root, '.qa'), { recursive: true });
  writeFileSync(recordsPath(root, runId), `${JSON.stringify(records, null, 2)}\n`);
}

export function leftoverRecords(root: string, runId: string): string[] {
  const records = readRecords(root, runId);
  return records.created.filter((name) => !records.deleted.includes(name));
}
