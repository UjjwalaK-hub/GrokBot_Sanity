import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { planPath } from '../config/paths';
import type { RunPlan } from './build-plan';

export interface StoredPlan extends Omit<RunPlan, 'started'> {
  started_iso: string;
}

export function writeStoredPlan(root: string, plan: RunPlan): void {
  const target = planPath(root);
  mkdirSync(dirname(target), { recursive: true });
  const stored: StoredPlan = { ...plan, started_iso: plan.started.toISOString() };
  writeFileSync(target, `${JSON.stringify(stored, null, 2)}\n`);
}

export function readStoredPlan(root: string): RunPlan | null {
  try {
    const stored = JSON.parse(readFileSync(planPath(root), 'utf8')) as StoredPlan;
    if (!stored.run_id || !stored.started_iso) return null;
    const { started_iso, ...rest } = stored;
    return { ...rest, started: new Date(started_iso) };
  } catch {
    return null;
  }
}
