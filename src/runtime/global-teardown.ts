import { LOCATORS, locatorToken, requireConfirmed } from '../pages/locators';
import { repoRoot } from '../config/paths';
import { runCleanup } from './cleanup';
import { readLedger } from './ledger';
import { nameStamp } from './names';

/**
 * Always runs, including after a failed suite.
 * Archived names are removed only when the archive control is confirmed.
 * Until then the sweep is attempted and the unconfirmed control is reported.
 */
export default async function globalTeardown(): Promise<void> {
  const root = repoRoot();
  const note = locatorToken(LOCATORS.archiveOrDelete);
  const report = await runCleanup({
    ledger: readLedger(root),
    visible: [],
    currentStamp: nameStamp(),
    archive: async (name) => {
      requireConfirmed(LOCATORS.archiveOrDelete);
      throw new Error(`Archive for ${name} is not wired until the control is confirmed`);
    },
  });
  const detail = note ? `Archive control is unconfirmed (${note}).` : 'Archive control is confirmed.';
  console.log(`Teardown ran. Attempted ${report.attempted}. Failed ${report.failed.length}. ${detail}`);
}
