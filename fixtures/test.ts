import type { Download } from '@playwright/test';
import { test as base } from 'playwright-bdd';
import { attachNetworkGuard } from '../utils/network-guard';
import { CleanupBin } from './cleanup';
import type { RoleName } from './session';

export type Bag = {
  role?: RoleName;
  journey?: string;
  cohort?: string;
  notification?: string;
  memberEmail?: string;
  note?: string;
  nodes: string[];
  download?: Download;
};

type Fixtures = {
  bag: Bag;
  cleanupBin: CleanupBin;
};

export const test = base.extend<Fixtures>({
  bag: async ({}, use) => {
    await use({ nodes: [] });
  },
  cleanupBin: async ({ page }, use) => {
    const bin = new CleanupBin();
    await use(bin);
    await bin.flush(page);
  },
  page: async ({ page }, use) => {
    attachNetworkGuard(page);
    await use(page);
  },
});
