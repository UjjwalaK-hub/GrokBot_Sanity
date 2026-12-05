import { buildPlan } from '../plan/build-plan';
import { readStoredPlan, writeStoredPlan } from '../plan/store';
import { repoRoot } from '../config/paths';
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
}
