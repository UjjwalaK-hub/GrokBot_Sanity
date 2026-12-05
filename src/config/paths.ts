import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root (the hub root). Override with QA_REPO_ROOT in tests. */
export function repoRoot(): string {
  const override = process.env.QA_REPO_ROOT;
  if (override) return resolve(override);
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
}

export function evidenceDir(root: string, runId: string): string {
  return join(root, '04_RESULTS', 'evidence', runId);
}

export function planPath(root: string): string {
  return join(root, '.qa', 'plan.json');
}

export function recordsPath(root: string, runId: string): string {
  return join(root, '.qa', `records-${runId}.json`);
}

export function abortPath(root: string): string {
  return join(root, '.qa', 'abort.json');
}

export function finalizedMarker(root: string, runId: string): string {
  return join(evidenceDir(root, runId), '.finalized');
}
