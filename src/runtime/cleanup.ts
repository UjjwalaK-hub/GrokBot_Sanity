import type { LedgerEntry } from './ledger';
import { staleNames } from './names';

export interface CleanupReport {
  attempted: number;
  archived: string[];
  failed: { name: string; message: string }[];
}

/**
 * Archives or deletes every tracked name and every stale AUTO_SMOKE_ / AUTO_ORCH_ name.
 * A failure on one name does not stop the rest. The caller always invokes this.
 */
export async function runCleanup(input: {
  ledger: readonly LedgerEntry[];
  visible: readonly string[];
  currentStamp: string;
  archive: (name: string) => Promise<void>;
}): Promise<CleanupReport> {
  const targets = unique([...input.ledger.map((entry) => entry.name), ...staleNames(input.visible, input.currentStamp)]);
  const archived: string[] = [];
  const failed: { name: string; message: string }[] = [];
  for (const name of targets) {
    try {
      await input.archive(name);
      archived.push(name);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'cleanup failed';
      failed.push({ name, message });
    }
  }
  return { attempted: targets.length, archived, failed };
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
