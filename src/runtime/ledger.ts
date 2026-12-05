import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DataTag } from '../config/types';

export interface LedgerEntry {
  name: string;
  tag: DataTag;
  kind: string;
  runId: string;
  createdAt: string;
}

function ledgerPath(root: string): string {
  return join(root, '.qa', 'ledger.json');
}

export function readLedger(root: string): LedgerEntry[] {
  try {
    const parsed = JSON.parse(readFileSync(ledgerPath(root), 'utf8')) as { entries?: LedgerEntry[] };
    return Array.isArray(parsed.entries) ? parsed.entries : [];
  } catch {
    return [];
  }
}

export function writeLedger(root: string, entries: LedgerEntry[]): void {
  mkdirSync(join(root, '.qa'), { recursive: true });
  writeFileSync(ledgerPath(root), `${JSON.stringify({ entries }, null, 2)}\n`);
}

export function rememberEntity(root: string, entry: LedgerEntry): void {
  const entries = readLedger(root);
  if (!entries.some((item) => item.name === entry.name)) entries.push(entry);
  writeLedger(root, entries);
}

export function forgetEntity(root: string, name: string): void {
  writeLedger(
    root,
    readLedger(root).filter((entry) => entry.name !== name),
  );
}
