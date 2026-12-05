import { expect } from '@playwright/test';
import { absoluteUrl, routePath } from '../config/routes';
import { assertAutomationLabel, assertSyntheticMember, assertWritesAllowed } from '../utils/safety';
import { archiveByName } from './archive';
import { BasePage } from './base.page';
import { ShellPage } from './shell.page';

export class CohortPage extends BasePage {
  async openList(): Promise<void> {
    await this.page.goto(absoluteUrl(routePath('cohorts')), { waitUntil: 'domcontentloaded' });
    await expect(this.loc('page.cohorts')).toBeVisible();
  }

  async openArchivedTab(): Promise<void> {
    await this.loc('cohorts.archivedTab').click();
    await this.expectArchivedTab();
  }

  async expectArchivedTab(): Promise<void> {
    await expect(this.loc('cohorts.archivedTab')).toHaveAttribute('aria-selected', 'true');
    await expect(this.loc('cohorts.archivedPanel')).toBeVisible();
    await this.expectNoFatalError();
  }

  async create(name: string): Promise<void> {
    assertWritesAllowed('create cohort');
    assertAutomationLabel(name);
    await new ShellPage(this.page).useDesignatedTestClient();
    await this.openList();
    await this.loc('cohorts.create').click();
    await this.loc('cohorts.name').fill(name);
    await this.loc('cohorts.save').click();
    await expect(this.loc('cohorts.row').filter({ hasText: name })).toBeVisible();
  }

  async addSilentMember(email: string): Promise<void> {
    assertWritesAllowed('add cohort member');
    assertSyntheticMember(email);
    await this.refuseVisibleInvite();
    await this.loc('cohorts.silentAdd').click();
    await this.loc('cohorts.memberEmail').fill(email);
    await this.refuseVisibleInvite();
    await this.loc('cohorts.memberSave').click();
    await expect(this.loc('cohorts.memberRow').filter({ hasText: email })).toBeVisible();
  }

  async assignJourney(journeyName: string): Promise<void> {
    assertWritesAllowed('assign journey');
    assertAutomationLabel(journeyName);
    await this.loc('cohorts.journeySearch').fill(journeyName);
    await this.loc('cohorts.journeyOption').filter({ hasText: journeyName }).click();
    await expect(this.loc('cohorts.assignedJourney')).toContainText(journeyName);
  }

  async expectMemberAndJourney(email: string, journeyName: string): Promise<void> {
    await expect(this.loc('cohorts.memberRow').filter({ hasText: email })).toBeVisible();
    await expect(this.loc('cohorts.assignedJourney')).toContainText(journeyName);
  }

  async archive(name: string): Promise<void> {
    await archiveByName(this.page, {
      route: routePath('cohorts'),
      search: 'cohorts.search',
      name,
      row: 'cohorts.row',
      empty: 'cohorts.empty',
      action: 'cohorts.archive',
    });
  }

  private async refuseVisibleInvite(): Promise<void> {
    const invite = this.loc('cohorts.sendInvite');
    if ((await invite.count()) === 0) return;
    await expect(invite).toBeHidden();
  }
}
