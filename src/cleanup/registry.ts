import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export type CleanupKind = 'journey' | 'cohort' | 'notification' | 'blueprint' | 'sim' | 'other';

export interface CleanupRecord {
  name: string;
  kind: CleanupKind;
  deleted: boolean;
}

export interface CleanupRegistry {
  runId: string;
  prefix: string;
  records: CleanupRecord[];
}

export function emptyRegistry(runId: string, prefix: string): CleanupRegistry {
  return { runId, prefix, records: [] };
}

export function registerCreated(registry: CleanupRegistry, name: string, kind: CleanupKind): CleanupRegistry {
  if (!name.startsWith(registry.prefix) && !name.toLowerCase().startsWith(registry.prefix.toLowerCase())) {
    return registry;
  }
  if (registry.records.some((record) => record.name === name && record.kind === kind)) return registry;
  return { ...registry, records: [...registry.records, { name, kind, deleted: false }] };
}

export function registerDeleted(registry: CleanupRegistry, name: string): CleanupRegistry {
  return {
    ...registry,
    records: registry.records.map((record) => (record.name === name ? { ...record, deleted: true } : record)),
  };
}

export function leftovers(registry: CleanupRegistry): CleanupRecord[] {
  return registry.records.filter((record) => !record.deleted);
}

export function readCleanupRegistry(file: string): CleanupRegistry | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as CleanupRegistry;
  } catch {
    return null;
  }
}

export function writeCleanupRegistry(file: string, registry: CleanupRegistry): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(registry, null, 2)}\n`);
}
