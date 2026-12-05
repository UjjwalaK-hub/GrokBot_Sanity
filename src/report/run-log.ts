import { readFileSync, writeFileSync } from 'node:fs';
import type { ScenarioResult } from '../config/types';
import type { RunPlan } from '../plan/build-plan';
import { suiteRollups } from './summary';
import { formatIstStamp } from '../time/ist';

const MARKER = '<!-- Append new rows above this line';

export interface RunLogRow {
  run_id: string;
  started_ist: string;
  env: string;
  runner: 'playwright' | 'ai';
  suites: string;
  total: number;
  pass: number;
  fail: number;
  flaky: number;
  blocked: number;
  skipped: number;
  s1: number;
  s2: number;
  result: string;
  requester: string;
  evidence: string;
}

export function buildRunLogRow(input: {
  plan: RunPlan;
  scenarios: ScenarioResult[];
  evidence: string;
  severity: { S1: number; S2: number };
  result: string;
}): RunLogRow {
  const rollups = suiteRollups(input.plan, input.scenarios);
  const counts = {
    total: input.scenarios.length,
    pass: input.scenarios.filter((scenario) => scenario.status === 'PASS' || scenario.status === 'FLAKY').length,
    fail: input.scenarios.filter((scenario) => scenario.status === 'FAIL').length,
    flaky: input.scenarios.filter((scenario) => scenario.status === 'FLAKY').length,
    blocked: input.scenarios.filter((scenario) => scenario.status === 'BLOCKED').length,
    skipped: input.scenarios.filter((scenario) => scenario.status === 'SKIPPED').length,
  };
  return {
    run_id: input.plan.run_id,
    started_ist: formatIstStamp(input.plan.started),
    env: input.plan.env_id,
    runner: 'playwright',
    suites: formatSuitesCell(rollups),
    ...counts,
    s1: input.severity.S1,
    s2: input.severity.S2,
    result: input.result,
    requester: input.plan.requester,
    evidence: input.evidence,
  };
}

export function formatSuitesCell(rollups: { id: string; status: string }[]): string {
  const ran = rollups.filter((suite) => suite.status !== 'SKIPPED').map((suite) => suite.id);
  const skipped = rollups.filter((suite) => suite.status === 'SKIPPED').map((suite) => `[${suite.id}]`);
  const cells = [...ran, ...skipped];
  return cells.length > 0 ? cells.join(', ') : '-';
}

export function formatRunLogLine(row: RunLogRow): string {
  const cells = [
    row.run_id,
    row.started_ist,
    row.env,
    row.runner,
    row.suites,
    String(row.total),
    String(row.pass),
    String(row.fail),
    String(row.flaky),
    String(row.blocked),
    String(row.skipped),
    String(row.s1),
    String(row.s2),
    row.result,
    row.requester,
    row.evidence,
  ];
  return `| ${cells.join(' | ')} |`;
}

export function appendRunLog(filePath: string, row: RunLogRow): { appended: boolean; reason?: string } {
  const line = formatRunLogLine(row);
  const needle = `| ${row.run_id} |`;
  let content = '';
  try {
    content = readFileSync(filePath, 'utf8');
  } catch {
    content = `${MARKER}, keeping the table contiguous (no blank line between rows). -->\n`;
  }
  if (content.includes(needle)) return { appended: false, reason: 'duplicate' };
  const markerAt = content.indexOf(MARKER);
  let next: string;
  if (markerAt === -1) {
    const base = content.endsWith('\n') ? content : `${content}\n`;
    next = `${base}${line}\n`;
  } else {
    const before = content.slice(0, markerAt).replace(/\s*$/, '\n');
    next = `${before}${line}\n${content.slice(markerAt)}`;
  }
  writeFileSync(filePath, next);
  return { appended: true };
}
