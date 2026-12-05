import { existsSync, readFileSync } from 'node:fs';
import { planPath } from './paths';
import { loadRegistry } from './load-registry';

export interface FeatureRef {
  id: string;
  file: string;
}

/** Features for codegen. A live plan limits the list; otherwise every enabled suite is generated. */
export function featuresForPlaywright(root: string): FeatureRef[] {
  if (process.env.QA_USE_PLAN === '1' && existsSync(planPath(root))) {
    try {
      const stored = JSON.parse(readFileSync(planPath(root), 'utf8')) as {
        will_execute?: boolean;
        features?: FeatureRef[];
      };
      if (stored.will_execute && stored.features && stored.features.length > 0) return stored.features;
    } catch {
      // Fall through to the registry so codegen still sees the starter suites.
    }
  }
  const registry = loadRegistry(root);
  return registry.suites
    .filter((suite) => suite.enabled)
    .sort((a, b) => a.registryIndex - b.registryIndex)
    .map((suite) => ({ id: suite.id, file: suite.file }));
}
