import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { load } from 'js-yaml';
import { ConfigError } from './load-env';
import type { Priority, Registry, SelectionDef, SuiteEntry, SuiteMode } from './types';

const PRIORITIES = new Set<Priority>(['P1', 'P2', 'P3', 'P4']);

export function loadRegistry(root: string): Registry {
  const relative = join('03_ORCHESTRATOR', 'SUITE-REGISTRY.yaml');
  const absolute = join(root, relative);
  let raw: string;
  try {
    raw = readFileSync(absolute, 'utf8');
  } catch {
    throw new ConfigError(`Registry not found: ${relative}`);
  }
  let parsed: unknown;
  try {
    parsed = load(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'YAML parse error';
    throw new ConfigError(`Registry did not parse: ${message}`);
  }
  if (!isRecord(parsed)) throw new ConfigError('Registry is not a YAML mapping');
  const defaults = isRecord(parsed.defaults) ? parsed.defaults : {};
  const suitesRaw = parsed.suites;
  if (!Array.isArray(suitesRaw)) throw new ConfigError('Registry suites must be a list');
  const suites = suitesRaw.map((item, index) => normalizeSuite(item, index));
  const ids = new Set<string>();
  for (const suite of suites) {
    if (ids.has(suite.id)) throw new ConfigError(`Duplicate registry id ${suite.id}`);
    ids.add(suite.id);
  }
  const selections: Record<string, SelectionDef> = {};
  if (parsed.selections != null) {
    if (!isRecord(parsed.selections)) throw new ConfigError('Registry selections must be a mapping');
    for (const [name, value] of Object.entries(parsed.selections)) {
      selections[name] = normalizeSelection(name, value);
    }
  }
  const priority = Array.isArray(defaults.priority_order)
    ? defaults.priority_order.map((item) => String(item))
    : ['P1', 'P2', 'P3', 'P4'];
  return {
    schema_version: typeof parsed.schema_version === 'number' ? parsed.schema_version : 1,
    defaults: {
      priority_order: priority,
      continue_on_failure: defaults.continue_on_failure !== false,
      stop_on_s1: defaults.stop_on_s1 !== false,
      timeout_min: typeof defaults.timeout_min === 'number' ? defaults.timeout_min : 20,
    },
    suites,
    selections,
  };
}

function normalizeSuite(value: unknown, index: number): SuiteEntry {
  if (!isRecord(value)) throw new ConfigError(`suites[${index}] is not a mapping`);
  const mode = stringOf(value.mode);
  if (mode !== 'read-only' && mode !== 'writes-data') {
    throw new ConfigError(`suites[${index}].mode must be read-only or writes-data`);
  }
  const priority = stringOf(value.priority) as Priority;
  if (!PRIORITIES.has(priority)) throw new ConfigError(`suites[${index}].priority must be P1..P4`);
  const depends = value.depends_on;
  const dependsOn = depends == null ? [] : stringArray(depends, `suites[${index}].depends_on`);
  return {
    id: stringOf(value.id),
    file: stringOf(value.file).replaceAll('\\', '/'),
    title: stringOf(value.title),
    env_allow: stringArray(value.env_allow, `suites[${index}].env_allow`),
    mode: mode as SuiteMode,
    tags: stringArray(value.tags ?? [], `suites[${index}].tags`),
    priority,
    enabled: value.enabled !== false,
    owner: value.owner == null ? '' : stringOf(value.owner),
    stop_on_s1: value.stop_on_s1 !== false,
    timeout_min: typeof value.timeout_min === 'number' ? value.timeout_min : 20,
    depends_on: dependsOn,
    registryIndex: index,
  };
}

function normalizeSelection(name: string, value: unknown): SelectionDef {
  if (!isRecord(value)) throw new ConfigError(`selections.${name} is not a mapping`);
  return {
    tags_any: value.tags_any == null ? [] : stringArray(value.tags_any, `selections.${name}.tags_any`),
    ids: value.ids == null ? [] : stringArray(value.ids, `selections.${name}.ids`),
    ...(typeof value.env === 'string' ? { env: value.env } : {}),
    all_enabled: value.all_enabled === true,
  };
}

function stringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) throw new ConfigError(`${label} must be a list`);
  return value.map((item) => {
    if (typeof item !== 'string' || item.length === 0) {
      throw new ConfigError(`${label} entries must be strings`);
    }
    return item;
  });
}

function stringOf(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) throw new ConfigError('Expected a string');
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
