import { expect, type Download } from '@playwright/test';
import { isPlaceholder, readEnv } from '../config/env';
import { absoluteUrl, routePath } from '../config/routes';
import { AUTOMATION_PREFIX, assertAutomationLabel, assertWritesAllowed } from '../utils/safety';
import { BasePage } from './base.page';
import { ShellPage } from './shell.page';

/**
 * Studio side of an integrated simulation only.
 * Nothing here opens the participant sim or asserts scoring.
 */
export class SimulationPage extends BasePage {
  async open(activityName: string): Promise<void> {
    if (isPlaceholder(activityName)) {
      throw new Error('SIM_ACTIVITY_NAME is not set. Refusing to guess a simulation.');
    }
    await new ShellPage(this.page).useDesignatedTestClient();
    await this.page.goto(absoluteUrl(routePath('journeys')), { waitUntil: 'domcontentloaded' });
    await this.loc('sim.activitySearch').fill(activityName);
    await this.loc('sim.open').filter({ hasText: activityName }).click();
    await expect(this.loc('sim.studioPanel')).toBeVisible();
  }

  async setNote(value: string): Promise<void> {
    assertWritesAllowed('set simulation note');
    assertAutomationLabel(value);
    const note = this.loc('sim.note');
    await note.fill(value);
    await this.loc('sim.save').click();
    await expect(note).toHaveValue(value);
  }

  async expectNote(value: string): Promise<void> {
    await expect(this.loc('sim.note')).toHaveValue(value);
  }

  async clearProbeNote(): Promise<void> {
    const note = this.loc('sim.note');
    await expect(note).toBeVisible();
    const current = await note.inputValue();
    if (!current.startsWith(AUTOMATION_PREFIX)) return;
    await note.fill('');
    await this.loc('sim.save').click();
    await expect(note).toHaveValue('');
  }

  async pushScreen(): Promise<void> {
    assertWritesAllowed('push simulation screen');
    await this.loc('sim.push').click();
    await this.expectPushAcknowledged();
  }

  async expectPushAcknowledged(): Promise<void> {
    await expect(this.loc('sim.pushAck')).toBeVisible();
  }

  async exportData(): Promise<Download> {
    const download = this.page.waitForEvent('download');
    await this.loc('sim.export').click();
    return download;
  }

  async expectDashboardValue(): Promise<void> {
    const value = this.loc('sim.dashboardValue').first();
    await expect(value).toBeVisible();
    await expect(value).not.toHaveText(/^\s*$/);
    await expect(value).not.toHaveText(/error|undefined|NaN/i);
  }
}
