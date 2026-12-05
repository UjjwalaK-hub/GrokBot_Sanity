import { test as base } from 'playwright-bdd';
import { QaContext } from './runtime/qa-context';

export const test = base.extend<{ qa: QaContext }>({
  qa: async ({ page }, use, testInfo) => {
    const qa = await QaContext.create(page, testInfo);
    await use(qa);
    await qa.cleanupCreated();
    await qa.finalize();
  },
});
