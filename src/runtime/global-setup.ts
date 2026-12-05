import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { prepareRoleSessions } from '../auth/login-flow';
import { loadEnv } from '../config/load-env';
import { repoRoot } from '../config/paths';
import { buildPlan } from '../plan/build-plan';
import { readStoredPlan, writeStoredPlan } from '../plan/store';
import { finalizeRun } from '../report/finalize';

export default async function globalSetup(): Promise<void> {
  const root = repoRoot();
  const stored = readStoredPlan(root);
  const envId = stored?.env_id || process.env.ENV || process.env.QA_ENV || '';
  const selection = stored?.selection || process.env.QA_SELECTION || '';
  const plan = buildPlan({
    root,
    envId,
    selection,
    requester: stored?.requester || process.env.QA_REQUESTER || 'playwright',
    dryRun: false,
    runId: stored?.run_id,
    now: stored?.started ?? new Date(),
    checkSecrets: true,
  });
  writeStoredPlan(root, plan);
  if (!plan.will_execute) {
    const file = await finalizeRun({ root, plan, scenarios: [], appendLog: true, notify: true });
    throw new Error(file.summary_text);
  }
  const env = loadEnv(root, plan.env_id);
  const prepared = await prepareRoleSessions(env);
  mkdirSync(join(root, '.qa'), { recursive: true });
  writeFileSync(join(root, '.qa', 'auth-block.json'), `${JSON.stringify(prepared, null, 2)}\n`);
  for (const message of prepared.messages) console.log(message);
}
