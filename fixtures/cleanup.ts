import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { readEnv } from '../config/env';
import { CohortPage } from '../pages/cohort.page';
import { JourneyEditorPage } from '../pages/journey-editor.page';
import { NotificationsPage } from '../pages/notifications.page';
import { SimulationPage } from '../pages/simulation.page';
import { assertAutomationLabel } from '../utils/safety';

export type EntityKind = 'journey' | 'cohort' | 'notification' | 'simulation';

type Tracked = {
  id: string;
  kind: EntityKind;
  name: string;
};

type LedgerEntry = Tracked & {
  status: 'pending' | 'cleaned' | 'failed';
  at: string;
  error?: string;
};

const ledgerPath = path.join('reports', 'cleanup-ledger.jsonl');

function append(entry: LedgerEntry): void {
  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
  fs.appendFileSync(ledgerPath, `${JSON.stringify(entry)}\n`);
}

export function readOutstanding(): Tracked[] {
  if (!fs.existsSync(ledgerPath)) return [];
  const latest = new Map<string, LedgerEntry>();
  for (const line of fs.readFileSync(ledgerPath, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const entry = JSON.parse(line) as LedgerEntry;
    latest.set(entry.id, entry);
  }
  return [...latest.values()].filter((entry) => entry.status !== 'cleaned');
}

async function archiveEntity(page: Page, kind: EntityKind, name: string): Promise<void> {
  assertAutomationLabel(name);
  if (kind === 'journey') {
    await new JourneyEditorPage(page).archive(name);
    return;
  }
  if (kind === 'cohort') {
    await new CohortPage(page).archive(name);
    return;
  }
  if (kind === 'notification') {
    await new NotificationsPage(page).deleteDraft(name);
    return;
  }
  const activity = readEnv().simActivityName;
  const sims = new SimulationPage(page);
  await sims.open(activity);
  await sims.clearProbeNote();
}

export class CleanupBin {
  private entities: Tracked[] = [];

  track(kind: EntityKind, name: string): void {
    assertAutomationLabel(name);
    const id = `${kind}:${name}`;
    if (this.entities.some((entity) => entity.id === id)) return;
    const entity = { id, kind, name };
    this.entities.push(entity);
    append({ ...entity, status: 'pending', at: new Date().toISOString() });
  }

  async flush(page: Page): Promise<void> {
    const problems: string[] = [];
    for (const entity of [...this.entities].reverse()) {
      try {
        await archiveEntity(page, entity.kind, entity.name);
        append({ ...entity, status: 'cleaned', at: new Date().toISOString() });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        append({
          ...entity,
          status: 'failed',
          at: new Date().toISOString(),
          error: message.replace(/\s+/g, ' ').slice(0, 500),
        });
        problems.push(`${entity.kind} ${entity.name}`);
      }
    }
    this.entities = [];
    if (problems.length > 0) {
      console.error(`Cleanup failed for ${problems.join(', ')}. Global teardown will retry.`);
    }
  }
}

export async function archiveOutstanding(page: Page): Promise<string[]> {
  const failed: string[] = [];
  for (const entity of readOutstanding()) {
    try {
      await archiveEntity(page, entity.kind, entity.name);
      append({ ...entity, status: 'cleaned', at: new Date().toISOString() });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      append({
        ...entity,
        status: 'failed',
        at: new Date().toISOString(),
        error: message.replace(/\s+/g, ' ').slice(0, 500),
      });
      failed.push(entity.name);
    }
  }
  return failed;
}
