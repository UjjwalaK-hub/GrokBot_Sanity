import { expect } from '@playwright/test';
import { absoluteUrl, routePath } from '../config/routes';
import { assertAutomationLabel, assertWritesAllowed } from '../utils/safety';
import { archiveByName } from './archive';
import { BasePage } from './base.page';
import { ShellPage } from './shell.page';

export class JourneyEditorPage extends BasePage {
  async createDraft(name: string): Promise<void> {
    assertWritesAllowed('create journey');
    assertAutomationLabel(name);
    await new ShellPage(this.page).useDesignatedTestClient();
    await this.page.goto(absoluteUrl(routePath('journeys')), { waitUntil: 'domcontentloaded' });
    await this.loc('journey.create').click();
    await this.loc('journey.name').fill(name);
    await this.loc('journey.createConfirm').click();
    await expect(this.loc('journey.saveDraft')).toBeVisible();
  }

  async addStage(name: string): Promise<void> {
    await this.loc('journey.stageAdd').click();
    await this.loc('journey.stageName').fill(name);
    await this.loc('journey.stageSave').click();
    await expect(this.loc('journey.stage').filter({ hasText: name })).toBeVisible();
  }

  async addNode(name: string): Promise<void> {
    await this.loc('journey.nodeAdd').click();
    await this.loc('journey.nodeName').fill(name);
    await this.loc('journey.nodeSave').click();
    await expect(this.loc('journey.node').filter({ hasText: name })).toBeVisible();
  }

  async saveDraft(): Promise<void> {
    await this.loc('journey.saveDraft').click();
    await expect(this.loc('journey.draftStatus')).toHaveText(/draft/i);
  }

  /**
   * Drags the second named node onto the first. The assumption is that the drop
   * places the dragged node first. The assertion records the order either way.
   */
  async reorderNodes(first: string, second: string): Promise<void> {
    const nodes = this.loc('journey.node');
    await nodes.filter({ hasText: second }).dragTo(nodes.filter({ hasText: first }));
    await this.saveDraft();
    await expect(nodes.nth(0)).toContainText(second);
    await expect(nodes.nth(1)).toContainText(first);
  }

  async expectNodeOrder(first: string, second: string): Promise<void> {
    const nodes = this.loc('journey.node');
    await expect(nodes.nth(0)).toContainText(second);
    await expect(nodes.nth(1)).toContainText(first);
  }

  async archive(name: string): Promise<void> {
    await archiveByName(this.page, {
      route: routePath('journeys'),
      search: 'journey.search',
      name,
      row: 'journey.row',
      empty: 'journey.empty',
      action: 'journey.archive',
    });
  }
}
