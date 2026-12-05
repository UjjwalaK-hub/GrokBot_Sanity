import { test as setup } from '@playwright/test';
import { loadEnv } from '../config/load-env';
import { repoRoot } from '../config/paths';
import { performLogin } from './login-flow';

const envId = (process.env.ENV || process.env.QA_ENV || 'preprod').toLowerCase();
const env = loadEnv(repoRoot(), envId === 'prod' ? 'prod' : 'preprod');

setup('authenticate admin', async ({ page }) => {
  await performLogin(page, env, { role: 'admin' });
});

setup('authenticate facilitator', async ({ page }) => {
  await performLogin(page, env, { role: 'facilitator' });
});
