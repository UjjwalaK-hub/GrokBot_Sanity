import { expect } from '@playwright/test';
import { basicUnlockRule, cohortOverride } from '../config/rules';
import { absoluteUrl, routePath } from '../config/routes';
import { assertAutomationLabel, assertWritesAllowed } from '../utils/safety';
import { BasePage } from './base.page';
import { ShellPage } from './shell.page';

export class BlueprintPage extends BasePage {
  async openJourneyRules(): Promise<void> {
    await this.loc('blueprint.open').click();
    await expect(this.loc('blueprint.panel')).toBeVisible();
    await expect(this.loc('blueprint.addRule')).toBeVisible();
  }

  async expectV1Limits(): Promise<void> {
    await expect(this.loc('blueprint.panel')).toBeVisible();
    await expect(this.loc('blueprint.or')).toHaveCount(0);
    await expect(this.loc('blueprint.hideShow')).toHaveCount(0);
    await expect(this.loc('blueprint.staticDate')).toHaveCount(0);
  }

  async applyBasicUnlockRule(): Promise<void> {
    assertWritesAllowed('apply journey blueprint rule');
    await this.loc('blueprint.addRule').click();
    await this.loc('blueprint.attribute').selectOption(basicUnlockRule.attribute);
    await this.loc('blueprint.operator').selectOption(basicUnlockRule.operator);
    await this.loc('blueprint.value').fill(basicUnlockRule.value);
    await this.loc('blueprint.action').selectOption(basicUnlockRule.action);
    await this.loc('blueprint.save').click();
  }

  async expectBasicRuleSaved(): Promise<void> {
    const row = this.loc('blueprint.ruleRow');
    await expect(row).toContainText(basicUnlockRule.attribute);
    await expect(row).toContainText(basicUnlockRule.action);
  }

  async openCohortOverrides(cohortName: string): Promise<void> {
    assertAutomationLabel(cohortName);
    await new ShellPage(this.page).useDesignatedTestClient();
    await this.page.goto(absoluteUrl(routePath('cohorts')), { waitUntil: 'domcontentloaded' });
    await this.loc('cohorts.search').fill(cohortName);
    await this.loc('cohorts.row').filter({ hasText: cohortName }).click();
    await this.loc('blueprint.cohortOverrides').click();
    await expect(this.loc('blueprint.overridePanel')).toBeVisible();
  }

  async applyCohortOverride(): Promise<void> {
    assertWritesAllowed('apply cohort blueprint override');
    await this.loc('blueprint.overrideValue').fill(cohortOverride.value);
    await this.loc('blueprint.saveOverride').click();
  }

  async expectOverrideSaved(): Promise<void> {
    await expect(this.loc('blueprint.overrideRow')).toContainText(cohortOverride.value);
  }
}
