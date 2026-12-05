import type { EnvConfig, RunStatus, SuiteEntry, SuiteMode } from '../config/types';
import { ConfigError, loadEnv } from '../config/load-env';
import { loadRegistry } from '../config/load-registry';
import { isStepMatch, matchStep } from '../gherkin/match';
import { loadFeatureFiles, type ParsedFeature, type PlannedScenario } from '../gherkin/parse';
import { guardG1, guardG2EnvFlags, guardG2Suite, guardG3Base, guardG4Names, guardG5, guardG6, guardG7, guardG8Hygiene, guardG8Presence, tagMismatchWarning } from '../guards/guards';
import type { GuardResult } from '../guards/types';
import { parseSelection, selectionMatches } from '../selection/resolve';
import { formatRunId } from '../time/ist';

export interface PlanScenario extends PlannedScenario {
  suite_id: string;
  scenario_no: number;
}

export type SuiteDisposition = 'run' | 'skipped' | 'blocked';

export interface PlanSuite {
  id: string;
  title: string;
  file: string;
  mode: SuiteMode;
  priority: string;
  owner: string;
  timeout_min: number;
  stop_on_s1: boolean;
  disposition: SuiteDisposition;
  reason: string;
  reason_code: string | null;
  scenarios: PlanScenario[];
  tags: string[];
}

export interface RunPlan {
  run_id: string;
  started: Date;
  env_id: string;
  base_url: string;
  selection: string;
  requester: string;
  dry_run: boolean;
  result: RunStatus;
  /** When false, the browser must not start. */
  will_execute: boolean;
  usage_error: string | null;
  block_reason: string | null;
  suites: PlanSuite[];
  guards: GuardResult[];
  warnings: string[];
  /** Feature files to generate, in run order. Empty when the run must not start. */
  features: { id: string; file: string }[];
  todo_lines: Record<string, number[]>;
  scenario_total: number;
}

export interface BuildPlanOptions {
  root: string;
  envId: string;
  selection: string;
  requester: string;
  dryRun: boolean;
  now?: Date;
  runId?: string;
  /** Real runs require credential env vars. Dry runs do not. */
  checkSecrets?: boolean;
  isSecretSet?: (name: string) => boolean;
}

export function buildPlan(options: BuildPlanOptions): RunPlan {
  const now = options.now ?? new Date();
  const envId = options.envId.trim().toLowerCase();
  const checkSecrets = options.checkSecrets ?? !options.dryRun;
  const guards: GuardResult[] = [];
  const warnings: string[] = [];
  const base = blankPlan(options, now, envId);

  let env: EnvConfig | null = null;
  let loadError: string | null = null;
  if (envId === 'preprod' || envId === 'prod') {
    try {
      env = loadEnv(options.root, envId);
    } catch (error) {
      loadError = error instanceof Error ? error.message : 'Could not load the ENV file';
    }
  }
  const g1 = guardG1(envId, env, loadError);
  guards.push(g1);
  if (!env || g1.status === 'BLOCK') {
    return finish(base, guards, warnings, [], true, g1.message, null);
  }
  base.base_url = env.base_url;

  let other: EnvConfig | null = null;
  const otherId = env.env_id === 'prod' ? 'preprod' : 'prod';
  try {
    other = loadEnv(options.root, otherId);
  } catch (error) {
    warnings.push(`Could not load ${otherId} for the cross-env host check: ${error instanceof Error ? error.message : 'unknown error'}`);
  }

  let registry;
  try {
    registry = loadRegistry(options.root);
  } catch (error) {
    const message = error instanceof ConfigError ? error.message : 'Could not load the suite registry';
    guards.push({
      id: 'G5',
      checkpoint: 'PRE-RUN',
      status: 'BLOCK',
      severity: 'S1',
      scope: 'run',
      stopRun: true,
      message,
    });
    return finish(base, guards, warnings, [], true, message, null);
  }

  let features: ParsedFeature[] = [];
  try {
    features = loadFeatureFiles(options.root);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not parse feature files';
    guards.push({
      id: 'STEPS',
      checkpoint: 'PRE-RUN',
      status: 'BLOCK',
      severity: 'S1',
      scope: 'run',
      stopRun: true,
      message,
    });
    return finish(base, guards, warnings, [], true, message, null);
  }

  const query = parseSelection(options.selection, registry);
  if (query.envLimit && query.envLimit.toLowerCase() !== env.env_id) {
    const message = `Selection "${options.selection}" is limited to ${query.envLimit}; this run is ${env.env_id}.`;
    return finish(base, guards, warnings, [], false, null, message);
  }
  if (query.usageError) return finish(base, guards, warnings, [], false, null, query.usageError);

  guards.push(guardG8Hygiene(options.root));
  guards.push(guardG4Names(env, other));
  guards.push(guardG3Base(env, other));
  guards.push(guardG2EnvFlags(env));
  if (checkSecrets) {
    const isSet = options.isSecretSet ?? ((name: string) => Boolean(process.env[name]?.length));
    guards.push(guardG8Presence(env, isSet));
  }

  const featureByFile = new Map(features.map((feature) => [feature.file, feature]));
  const featureById = new Map(features.filter((feature) => feature.idTag).map((feature) => [feature.idTag!.toLowerCase(), feature]));
  const suites: PlanSuite[] = [];

  for (const id of query.ids) {
    if (!registry.suites.some((suite) => suite.id.toLowerCase() === id.toLowerCase())) {
      suites.push(blockedSuite(id, id, '', 'read-only', `GUARD-G5`, `${id} is not in the registry`));
      guards.push({
        id: 'G5',
        checkpoint: 'PRE-SUITE',
        status: 'BLOCK',
        severity: 'S1',
        scope: 'suite',
        stopRun: false,
        message: `${id} is not in the registry`,
        suiteId: id,
      });
    }
  }

  const considered = registry.suites.filter((suite) => {
    const feature = featureByFile.get(suite.file) ?? featureById.get(suite.id.toLowerCase());
    const tags = [...suite.tags, ...(feature?.tags ?? []), `@${suite.id}`];
    return selectionMatches({ query, id: suite.id, tags });
  });

  for (const feature of features) {
    if (registry.suites.some((suite) => suite.file === feature.file)) continue;
    const selected = selectionMatches({ query, id: feature.idTag ?? feature.file, tags: feature.tags });
    if (selected) {
      warnings.push(`Unregistered feature matches this selection and will not run: ${feature.file}`);
      suites.push(blockedSuite(feature.idTag ?? feature.file, feature.name, feature.file, 'read-only', 'GUARD-G5', `${feature.file} is not in the registry`));
      guards.push({
        id: 'G5',
        checkpoint: 'PRE-SUITE',
        status: 'BLOCK',
        severity: 'S1',
        scope: 'suite',
        stopRun: false,
        message: `${feature.file} is not registered`,
        suiteId: feature.idTag ?? undefined,
      });
    } else {
      warnings.push(`Unregistered feature is ignored: ${feature.file}`);
    }
  }

  const runnable: { suite: SuiteEntry; plan: PlanSuite; feature: ParsedFeature }[] = [];

  for (const suite of considered) {
    const feature = featureByFile.get(suite.file);
    const effective = effectOf(suite, feature);
    for (const warning of effective.warnings) {
      warnings.push(warning);
      guards.push(tagMismatchWarning(suite.id, warning));
    }
    const tagOk = feature?.idTag?.toLowerCase() === suite.id.toLowerCase();
    const g5 = guardG5({
      id: suite.id,
      registered: true,
      enabled: suite.enabled,
      envAllowed: suite.env_allow.some((item) => item.toLowerCase() === env.env_id),
      fileExists: Boolean(feature),
      tagMatches: tagOk,
      duplicateId: false,
    });
    if (!feature || !tagOk) {
      guards.push(g5);
      suites.push(suitePlan(suite, effective.mode, effective.tags, 'blocked', g5.message, 'GUARD-G5', []));
      continue;
    }
    if (!suite.enabled || hasTag(effective.tags, '@wip') || hasTag(effective.tags, '@manual')) {
      const reason = !suite.enabled ? 'disabled in the registry' : hasTag(effective.tags, '@wip') ? '@wip' : '@manual (Playwright skips @manual)';
      guards.push({ ...g5, status: 'SKIP', message: `${suite.id} skipped: ${reason}`, severity: null, stopRun: false });
      suites.push(suitePlan(suite, effective.mode, effective.tags, 'skipped', reason, null, numberScenarios(suite.id, feature)));
      continue;
    }
    if (g5.status === 'SKIP') {
      guards.push(g5);
      suites.push(suitePlan(suite, effective.mode, effective.tags, 'skipped', g5.message, null, numberScenarios(suite.id, feature)));
      continue;
    }
    if (env.env_id === 'prod') {
      const g2 = guardG2Suite(env, { id: suite.id, mode: effective.mode, envAllow: suite.env_allow, tags: effective.tags });
      guards.push(g2);
      if (g2.status === 'BLOCK') {
        suites.push(suitePlan(suite, effective.mode, effective.tags, 'skipped', g2.message, 'GUARD-G2', numberScenarios(suite.id, feature)));
        continue;
      }
    }
    const undefinedSteps = undefinedStepTexts(feature);
    if (undefinedSteps.length > 0) {
      const message = `${suite.id} has steps with no definition: ${undefinedSteps.slice(0, 5).join(' | ')}`;
      guards.push({
        id: 'STEPS',
        checkpoint: 'PRE-SUITE',
        status: 'BLOCK',
        severity: 'S2',
        scope: 'suite',
        stopRun: false,
        message,
        suiteId: suite.id,
      });
      suites.push(suitePlan(suite, effective.mode, effective.tags, 'blocked', message, 'UNDEFINED-STEP', numberScenarios(suite.id, feature)));
      continue;
    }
    const stepGuard = stepGuards(env, suite.id, effective.mode, feature);
    guards.push(...stepGuard.guards);
    if (stepGuard.blocked) {
      suites.push(suitePlan(suite, effective.mode, effective.tags, 'blocked', stepGuard.blocked.message, `GUARD-${stepGuard.blocked.id}`, numberScenarios(suite.id, feature)));
      continue;
    }
    for (const warning of stepGuard.warnings) warnings.push(warning);
    const plan = suitePlan(suite, effective.mode, effective.tags, 'run', '', null, numberScenarios(suite.id, feature));
    suites.push(plan);
    runnable.push({ suite, plan, feature });
  }

  const ordered = orderRunnables(runnable);
  const orderedIds = new Set(ordered.map((item) => item.suite.id));
  for (const item of ordered) {
    for (const dep of item.suite.depends_on) {
      if (!orderedIds.has(dep)) {
        warnings.push(`${item.suite.id} depends on ${dep}, which is not in this selection. The suite is expected to create its own prerequisite data.`);
      }
    }
  }

  const preRunBlock = guards.find((item) => item.status === 'BLOCK' && item.stopRun && item.checkpoint === 'PRE-RUN');
  const suiteBlock = suites.some((suite) => suite.disposition === 'blocked');
  const willExecute = !preRunBlock && !suiteBlock && ordered.length > 0;
  if (preRunBlock || suiteBlock) {
    for (const suite of suites) {
      if (suite.disposition === 'run') {
        suite.disposition = 'blocked';
        suite.reason = preRunBlock?.message ?? 'Not started because another selected suite is blocked';
        suite.reason_code = preRunBlock ? `GUARD-${preRunBlock.id}` : 'BLOCKED';
      }
    }
  }

  const featuresToRun = willExecute ? ordered.map((item) => ({ id: item.suite.id, file: item.suite.file })) : [];
  // Reorder suite list so runnable suites follow priority / depends_on, with skipped and blocked after their registry order.
  const runPlans = ordered.map((item) => item.plan);
  const rest = suites.filter((suite) => !runPlans.includes(suite));
  const finalSuites = [...runPlans, ...rest];
  const todo: Record<string, number[]> = {};
  for (const item of ordered) todo[item.suite.id] = item.feature.todoLines;

  const scenarioTotal = finalSuites.reduce((sum, suite) => sum + suite.scenarios.length, 0);
  const blocked = Boolean(preRunBlock) || suiteBlock;
  const result: RunStatus = blocked ? 'BLOCKED' : 'PASS';
  return {
    ...base,
    result: query.usageError ? 'BLOCKED' : result,
    will_execute: willExecute,
    usage_error: null,
    block_reason: preRunBlock?.message ?? suites.find((suite) => suite.disposition === 'blocked')?.reason ?? null,
    suites: finalSuites,
    guards,
    warnings,
    features: featuresToRun,
    todo_lines: todo,
    scenario_total: scenarioTotal,
    base_url: env.base_url,
  };
}

function effectOf(suite: SuiteEntry, feature: ParsedFeature | undefined): { mode: SuiteMode; tags: string[]; warnings: string[] } {
  const warnings: string[] = [];
  const featureTags = feature?.tags ?? [];
  const fileSet = new Set(featureTags.map((tag) => tag.toLowerCase()));
  const registrySet = new Set(suite.tags.map((tag) => tag.toLowerCase()));
  for (const tag of suite.tags) {
    if (!fileSet.has(tag.toLowerCase())) warnings.push(`${suite.id}: registry tag ${tag} is missing on the Feature line`);
  }
  for (const tag of featureTags) {
    if (tag.toLowerCase() === `@${suite.id}`.toLowerCase()) continue;
    if (!registrySet.has(tag.toLowerCase())) {
      warnings.push(`${suite.id}: feature tag ${tag} is not listed in the registry`);
    }
  }
  let mode: SuiteMode = suite.mode;
  if (fileSet.has('@writes-data') && suite.mode === 'read-only') {
    mode = 'writes-data';
    warnings.push(`${suite.id}: feature is @writes-data but the registry says read-only; writes-data wins`);
  }
  if (suite.mode === 'writes-data' && !fileSet.has('@writes-data')) {
    warnings.push(`${suite.id}: registry mode is writes-data but the feature has no @writes-data tag`);
  }
  const tags = [...new Set([...suite.tags, ...featureTags])];
  return { mode, tags, warnings };
}

function stepGuards(env: EnvConfig, suiteId: string, mode: SuiteMode, feature: ParsedFeature): { guards: GuardResult[]; blocked: GuardResult | null; warnings: string[] } {
  const found: GuardResult[] = [];
  const warnings: string[] = [];
  let blocked: GuardResult | null = null;
  const flagOverride = env.safety.writes_disabled_by_flag;
  const prodLike = env.env_id === 'prod' ? !env.safety.prod_writes_allowed : env.read_only && !flagOverride;
  const checkPrefix = env.env_id === 'preprod' && mode === 'writes-data';
  for (const step of feature.steps) {
    if (prodLike) {
      const g6 = guardG6(env, step.kind, step.text, suiteId);
      if (g6.status !== 'PASS') found.push(g6);
      if (g6.status === 'BLOCK' && !blocked) blocked = g6;
    }
    if (checkPrefix) {
      const g7 = guardG7(env, step, suiteId);
      if (g7.status === 'BLOCK') {
        found.push(g7);
        if (!blocked) blocked = g7;
      } else if (g7.status === 'WARN') {
        found.push(g7);
        warnings.push(`${suiteId}: ${g7.message}`);
      }
    }
  }
  return { guards: found, blocked, warnings };
}

function undefinedStepTexts(feature: ParsedFeature): string[] {
  const missing: string[] = [];
  for (const step of feature.steps) {
    const matched = matchStep(step.text);
    if (!isStepMatch(matched)) missing.push(step.text);
  }
  return [...new Set(missing)];
}

function numberScenarios(suiteId: string, feature: ParsedFeature): PlanScenario[] {
  const scenarios: PlanScenario[] = [];
  let scenarioNo = 0;
  for (const scenario of feature.scenarios) {
    for (const row of scenario.rows) {
      scenarioNo += 1;
      scenarios.push({ ...row, suite_id: suiteId, scenario_no: scenarioNo });
    }
  }
  return scenarios;
}

function orderRunnables(items: { suite: SuiteEntry; plan: PlanSuite; feature: ParsedFeature }[]): typeof items {
  const pool = [...items].sort((a, b) => {
    const pa = priorityRank(a.suite.priority);
    const pb = priorityRank(b.suite.priority);
    if (pa !== pb) return pa - pb;
    return a.suite.registryIndex - b.suite.registryIndex;
  });
  const ordered: typeof items = [];
  let guardCount = 0;
  while (pool.length > 0 && guardCount < 50) {
    guardCount += 1;
    const index = pool.findIndex((item) =>
      item.suite.depends_on.every((dep) => ordered.some((done) => done.suite.id === dep) || !pool.some((pending) => pending.suite.id === dep)),
    );
    const pick = index === -1 ? 0 : index;
    const [next] = pool.splice(pick, 1);
    if (next) ordered.push(next);
  }
  return ordered;
}

function priorityRank(priority: string): number {
  const order = ['P1', 'P2', 'P3', 'P4'];
  const index = order.indexOf(priority);
  return index === -1 ? order.length : index;
}

function hasTag(tags: string[], expected: string): boolean {
  return tags.some((tag) => tag.toLowerCase() === expected.toLowerCase());
}

function suitePlan(
  suite: SuiteEntry,
  mode: SuiteMode,
  tags: string[],
  disposition: SuiteDisposition,
  reason: string,
  reasonCode: string | null,
  scenarios: PlanScenario[],
): PlanSuite {
  return {
    id: suite.id,
    title: suite.title,
    file: suite.file,
    mode,
    priority: suite.priority,
    owner: suite.owner,
    timeout_min: suite.timeout_min,
    stop_on_s1: suite.stop_on_s1,
    disposition,
    reason,
    reason_code: reasonCode,
    scenarios,
    tags,
  };
}

function blockedSuite(id: string, title: string, file: string, mode: SuiteMode, reasonCode: string, reason: string): PlanSuite {
  return {
    id,
    title,
    file,
    mode,
    priority: 'P4',
    owner: '',
    timeout_min: 0,
    stop_on_s1: true,
    disposition: 'blocked',
    reason,
    reason_code: reasonCode,
    scenarios: [],
    tags: [],
  };
}

function blankPlan(options: BuildPlanOptions, now: Date, envId: string): RunPlan {
  return {
    run_id: options.runId ?? formatRunId(now, envId || 'UNKNOWN'),
    started: now,
    env_id: envId,
    base_url: '',
    selection: options.selection,
    requester: options.requester,
    dry_run: options.dryRun,
    result: 'BLOCKED',
    will_execute: false,
    usage_error: null,
    block_reason: null,
    suites: [],
    guards: [],
    warnings: [],
    features: [],
    todo_lines: {},
    scenario_total: 0,
  };
}

function finish(
  base: RunPlan,
  guards: GuardResult[],
  warnings: string[],
  suites: PlanSuite[],
  blocked: boolean,
  blockReason: string | null,
  usageError: string | null,
): RunPlan {
  return {
    ...base,
    result: usageError || blocked ? 'BLOCKED' : 'PASS',
    will_execute: false,
    usage_error: usageError,
    block_reason: blockReason,
    suites,
    guards,
    warnings,
    features: [],
    scenario_total: 0,
  };
}
