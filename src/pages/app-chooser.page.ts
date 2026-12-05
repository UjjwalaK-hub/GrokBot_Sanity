import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';

/**
 * App chooser after login.
 * PLACEHOLDER: the chooser title and the Studio tile name are not confirmed.
 * Assumption: a button or link named "Studio" (Experience Cloud). Momenta may be a second tile.
 */
export class AppChooserPage {
  constructor(
    private readonly page: Page,
    private readonly env: EnvConfig,
  ) {}

  chooser() {
    return this.page
      .getByRole('heading', { name: /choose an app|your apps|app chooser/i })
      .or(this.page.getByRole('button', { name: 'Studio', exact: true }))
      .or(this.page.getByRole('link', { name: 'Studio', exact: true }));
  }

  appTile(name: string) {
    return this.page.getByRole('button', { name, exact: true }).or(this.page.getByRole('link', { name, exact: true }));
  }

  async choose(name: string): Promise<void> {
    await this.appTile(name).first().click({ timeout: this.env.timeouts_ms.action });
  }
}
