import { expect } from '@playwright/test';
import type { EnvConfig } from '../config/types';
import type { AppShellPage } from './app-shell.page';

/**
 * Journey screens are assumptions. Field names come from SAN-001 and are marked TODO there.
 * TODO(user): confirm the journeys nav label, create button, name field, and delete dialog.
 */
export class JourneysPage {
  constructor(
    private readonly shell: AppShellPage,
    private readonly env: EnvConfig,
  ) {}

  async openList(): Promise<void> {
    await this.shell.openFromNav('Journeys');
  }

  row(name: string) {
    return this.shell.recordRow(name);
  }

  async create(name: string, description?: string): Promise<void> {
    await this.shell.clickNamed('Create Journey');
    await this.shell.fillLabeled('Journey name', name);
    if (description !== undefined) await this.shell.fillLabeled('Description', description);
    await this.shell.clickNamed('Save');
  }

  /** Returns created when this run inserted the row, found when it was already listed. */
  async ensure(name: string): Promise<'found' | 'created'> {
    await this.openList();
    if (await this.row(name).first().isVisible().catch(() => false)) return 'found';
    await this.create(name);
    await expect(this.row(name).first()).toBeVisible({ timeout: this.env.timeouts_ms.assertion });
    return 'created';
  }

  async open(name: string): Promise<void> {
    await this.row(name).first().click({ timeout: this.env.timeouts_ms.action });
  }

  async startDelete(name: string): Promise<void> {
    // TODO(user): confirm whether Delete is on the row, an overflow menu, or the detail page.
    const row = this.row(name).first();
    const onRow = row.getByRole('button', { name: /^delete$/i });
    if (await onRow.count()) {
      await onRow.click();
      return;
    }
    await this.open(name);
    await this.shell.clickNamed('Delete');
  }

  async addStage(name: string): Promise<void> {
    // PLACEHOLDER: confirm Add stage and the stage name field.
    await this.shell.clickNamed('Add stage');
    await this.shell.fillLabeled('Stage name', name);
  }

  async addNode(name: string): Promise<void> {
    // PLACEHOLDER: confirm Add content / Add node.
    await this.shell.page.getByRole('button', { name: /add node|add content/i }).click({ timeout: this.env.timeouts_ms.action });
    await this.shell.fillLabeled('Node name', name);
  }

  async saveDraft(): Promise<void> {
    await this.shell.page.getByRole('button', { name: /save draft|^save$/i }).first().click({ timeout: this.env.timeouts_ms.action });
  }

  async reorderStages(): Promise<void> {
    // PLACEHOLDER: confirm a Move down control on the first stage. No fixed sleep; auto-wait on the button.
    await this.shell.page.getByRole('button', { name: /move down|reorder/i }).first().click({ timeout: this.env.timeouts_ms.action });
  }

  async publish(name: string): Promise<void> {
    await this.open(name);
    await this.shell.page.getByRole('button', { name: /^publish$/i }).click({ timeout: this.env.timeouts_ms.action });
  }

  publishDiff() {
    return this.shell.page.getByRole('region', { name: /publish diff|changes/i }).or(this.shell.page.getByText(/publish diff/i));
  }

  publishHistory() {
    return this.shell.page.getByRole('list', { name: /version history|history/i }).or(this.shell.page.getByText(/version/i));
  }

  async confirmDeletion(): Promise<void> {
    // TODO(user): confirm the dialog wording. Prefer the dialog's destructive button.
    const dialog = this.shell.page.getByRole('dialog');
    await dialog.getByRole('button', { name: /^(delete|confirm)$/i }).click({ timeout: this.env.timeouts_ms.action });
  }

  async deleteIfExists(name: string): Promise<void> {
    await this.openList();
    if (!(await this.row(name).first().isVisible().catch(() => false))) return;
    await this.startDelete(name);
    await this.confirmDeletion();
  }
}
