import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';

/**
 * Journey and cohort blueprints.
 * PLACEHOLDER: how to open each blueprint and the basic-rule control.
 * V1 must not require OR logic, Hide/Show, or a static date at journey blueprint level.
 */
export class BlueprintPage {
  constructor(
    private readonly page: Page,
    private readonly env: EnvConfig,
  ) {}

  async viewJourney(): Promise<void> {
    await this.page.getByRole('tab', { name: /blueprint/i }).or(this.page.getByRole('link', { name: /blueprint/i })).first().click({
      timeout: this.env.timeouts_ms.action,
    });
  }

  async viewCohort(): Promise<void> {
    await this.page.getByRole('link', { name: /cohort blueprint/i }).or(this.page.getByRole('tab', { name: /cohort blueprint/i })).first().click({
      timeout: this.env.timeouts_ms.action,
    });
  }

  orLogic() {
    return this.page.getByRole('button', { name: /^or$/i }).or(this.page.getByText(/^or logic$/i));
  }

  hideShow() {
    return this.page.getByRole('button', { name: /hide|show/i });
  }

  async applyNamed(name: string, kind: 'rule' | 'override'): Promise<void> {
    const add = this.page.getByRole('button', { name: kind === 'rule' ? /add rule|basic rule/i : /add override|override/i });
    await add.first().click({ timeout: this.env.timeouts_ms.action });
    const field = this.page.getByLabel(/rule name|override name|name/i);
    await field.first().fill(name, { timeout: this.env.timeouts_ms.action });
    await this.page.getByRole('button', { name: /^save$|^apply$/i }).first().click({ timeout: this.env.timeouts_ms.action });
  }
}
