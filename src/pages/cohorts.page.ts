import { expect } from '@playwright/test';
import type { EnvConfig } from '../config/types';
import type { AppShellPage } from './app-shell.page';

/**
 * Cohort screens are assumptions from SAN-002.
 * TODO(user): confirm fields (name, journey, dates, timezone) and how participants are added.
 * Never type a real person's mailbox. Callers pass QA_AUTO_ addresses only.
 */
export class CohortsPage {
  constructor(
    private readonly shell: AppShellPage,
    private readonly env: EnvConfig,
  ) {}

  async openList(): Promise<void> {
    await this.shell.openFromNav('Cohorts');
  }

  row(name: string) {
    return this.shell.recordRow(name);
  }

  async ensure(name: string): Promise<'found' | 'created'> {
    await this.openList();
    if (await this.row(name).first().isVisible().catch(() => false)) return 'found';
    await this.shell.clickNamed('Create Cohort');
    await this.shell.fillLabeled('Cohort name', name);
    await this.shell.clickNamed('Save');
    await expect(this.row(name).first()).toBeVisible({ timeout: this.env.timeouts_ms.assertion });
    return 'created';
  }

  async open(name: string): Promise<void> {
    await this.row(name).first().click({ timeout: this.env.timeouts_ms.action });
  }

  async addParticipants(emails: string[]): Promise<void> {
    for (const email of emails) {
      const box = this.shell.page.getByRole('textbox', { name: /email|participant/i });
      await box.first().fill(email, { timeout: this.env.timeouts_ms.action });
      const add = this.shell.page.getByRole('button', { name: /^add( participant)?$/i });
      if (await add.count()) await add.first().click();
    }
  }

  async expectParticipantCount(count: number): Promise<void> {
    // TODO(user): confirm where the count is shown (badge, table, or "N participants").
    const rows = this.shell.page.getByRole('row').filter({ hasText: /@/ });
    await expect(rows).toHaveCount(count, { timeout: this.env.timeouts_ms.assertion });
  }

  async startDelete(name: string): Promise<void> {
    const row = this.row(name).first();
    const onRow = row.getByRole('button', { name: /^delete$/i });
    if (await onRow.count()) {
      await onRow.click();
      return;
    }
    await this.open(name);
    await this.shell.clickNamed('Delete');
  }

  async assignJourney(journey: string, cohort: string): Promise<void> {
    await this.open(cohort);
    // PLACEHOLDER: confirm Assign journey.
    await this.shell.page.getByRole('button', { name: /assign journey/i }).click({ timeout: this.env.timeouts_ms.action });
    await this.shell.selectLabeled('Journey', journey);
    await this.shell.clickNamed('Save');
  }

  async deleteIfExists(name: string): Promise<void> {
    await this.openList();
    if (!(await this.row(name).first().isVisible().catch(() => false))) return;
    await this.startDelete(name);
    await this.confirmDeletion();
  }

  async confirmDeletion(): Promise<void> {
    const dialog = this.shell.page.getByRole('dialog');
    await dialog.getByRole('button', { name: /^(delete|confirm)$/i }).click({ timeout: this.env.timeouts_ms.action });
  }
}
