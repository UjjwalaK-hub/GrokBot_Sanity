import type { Page } from '@playwright/test';
import type { EnvConfig } from '../config/types';

/** Media Manager library. PLACEHOLDER: searchbox name. Read-only. */
export class MediaPage {
  constructor(
    private readonly page: Page,
    private readonly env: EnvConfig,
  ) {}

  async search(query: string): Promise<void> {
    const box = this.page.getByRole('searchbox', { name: /media|asset|search/i }).or(this.page.getByRole('textbox', { name: /search/i }));
    await box.first().fill(query, { timeout: this.env.timeouts_ms.action });
  }
}
