import { chromium } from '@playwright/test';
import { isSuiteConfigured, readEnv } from './config/env';
import { archiveOutstanding, readOutstanding } from './fixtures/cleanup';
import { authenticate } from './fixtures/session';
import { noteCleanupFailure } from './utils/publish-verdict';

export default async function globalTeardown(): Promise<void> {
  const pending = readOutstanding();
  if (pending.length === 0) return;
  const names = pending.map((entity) => entity.name);
  if (!isSuiteConfigured(readEnv())) {
    await noteCleanupFailure(pending.length, names);
    throw new Error(`Cleanup blocked for ${names.join(', ')}`);
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await authenticate(page, browser, 'Admin');
    const failed = await archiveOutstanding(page);
    if (failed.length > 0) {
      await noteCleanupFailure(failed.length, failed);
      throw new Error(`Cleanup failed for ${failed.join(', ')}`);
    }
  } finally {
    await browser.close();
  }
}
