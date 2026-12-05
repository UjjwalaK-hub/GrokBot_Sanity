import { expect, type Locator } from '@playwright/test';
import type { Severity } from '../config/types';
import { QaBlockedError } from '../runtime/errors';
import type { QaContext } from '../runtime/qa-context';

export async function runStep(
  qa: QaContext,
  expected: string,
  body: () => Promise<void>,
  severity: Severity = 'S3',
): Promise<void> {
  try {
    await body();
    await qa.assertClear();
  } catch (error) {
    if (error instanceof QaBlockedError) await qa.adopt(error);
    await qa.failFromUnknown(error, expected, severity);
  }
}

export async function expectVisible(qa: QaContext, locator: Locator, expected: string, severity: Severity = 'S3'): Promise<void> {
  await runStep(
    qa,
    expected,
    async () => {
      await expect(locator).toBeVisible({ timeout: qa.env.timeouts_ms.assertion });
    },
    severity,
  );
}

export async function expectHidden(qa: QaContext, locator: Locator, expected: string): Promise<void> {
  await runStep(qa, expected, async () => {
    await expect(locator).toBeHidden({ timeout: qa.env.timeouts_ms.assertion });
  });
}
