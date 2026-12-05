import type { EnvConfig, SafetyReason } from '../config/types';

export function truthy(value: string | undefined): boolean {
  if (!value) return false;
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
}

export interface SafetySource {
  DRY_RUN?: string;
  READ_ONLY?: string;
  QA_ALLOW_PROD_WRITES?: string;
  [key: string]: string | undefined;
}

/**
 * DRY_RUN and READ_ONLY disable writes and override the YAML.
 * Production stays read-only unless QA_ALLOW_PROD_WRITES is set,
 * and that flag still loses to DRY_RUN or READ_ONLY.
 */
export function applySafetyOverrides(env: EnvConfig, source: SafetySource = process.env): EnvConfig {
  const dry = truthy(source.DRY_RUN);
  const readOnlyFlag = truthy(source.READ_ONLY);
  const allowProd = truthy(source.QA_ALLOW_PROD_WRITES);
  const client = source[env.prod_writes.client_env] ?? '';
  const cohort = source[env.prod_writes.cohort_env] ?? '';
  let reason: SafetyReason = null;
  let writesDisabled = false;
  let byFlag = false;
  let prodWrites = false;
  let readOnly = env.read_only;
  let allowDestructive = env.allow_destructive_actions;

  if (dry || readOnlyFlag) {
    writesDisabled = true;
    byFlag = true;
    readOnly = true;
    allowDestructive = false;
    reason = dry ? 'DRY_RUN' : 'READ_ONLY';
  }
  if (env.env_id === 'prod' && !allowProd) {
    writesDisabled = true;
    readOnly = true;
    allowDestructive = false;
    if (!reason) reason = 'PROD';
  }
  if (env.env_id === 'prod' && allowProd && !dry && !readOnlyFlag) {
    prodWrites = true;
    writesDisabled = false;
    byFlag = false;
    readOnly = false;
    allowDestructive = true;
    reason = null;
  }

  return {
    ...env,
    read_only: readOnly,
    allow_destructive_actions: allowDestructive,
    prod_writes: { ...env.prod_writes, client, cohort },
    safety: {
      writes_disabled: writesDisabled,
      writes_disabled_by_flag: byFlag,
      dry_run: dry,
      read_only_flag: readOnlyFlag,
      prod_writes_allowed: prodWrites,
      reason,
    },
  };
}

export function writesDisabledMessage(env: EnvConfig): string {
  if (env.safety.reason === 'DRY_RUN') return 'DRY_RUN is set. Create and publish steps are disabled.';
  if (env.safety.reason === 'READ_ONLY') return 'READ_ONLY is set. Create and publish steps are disabled.';
  if (env.safety.reason === 'PROD') return 'Production is read-only. Create and publish steps are disabled.';
  return 'Create and publish steps are disabled.';
}
