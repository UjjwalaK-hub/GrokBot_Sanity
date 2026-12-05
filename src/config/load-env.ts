import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { load } from 'js-yaml';
import type { CaptureMode, EnvConfig, EnvId, RoleAuth, RoleName } from './types';

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export function envFileName(envId: string): string {
  return `ENV-${envId.toUpperCase()}.yaml`;
}

export function loadEnv(root: string, envId: string): EnvConfig {
  if (envId !== 'preprod' && envId !== 'prod') {
    throw new ConfigError(`Unknown env "${envId}". Expected preprod or prod.`);
  }
  const relative = join('01_ENV', envFileName(envId));
  const absolute = join(root, relative);
  let raw: string;
  try {
    raw = readFileSync(absolute, 'utf8');
  } catch {
    throw new ConfigError(`ENV file not found: ${relative}`);
  }
  let parsed: unknown;
  try {
    parsed = load(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'YAML parse error';
    throw new ConfigError(`ENV file ${relative} did not parse: ${message}`);
  }
  return normalizeEnv(parsed, envId, relative);
}

function normalizeEnv(value: unknown, requested: EnvId, file: string): EnvConfig {
  if (!isRecord(value)) throw new ConfigError(`${file} is not a YAML mapping`);
  const envId = stringField(value, 'env_id');
  if (envId !== requested) {
    throw new ConfigError(`${file} env_id is "${envId}", requested "${requested}"`);
  }
  const auth = recordField(value, 'auth');
  const login = recordField(auth, 'login_page');
  const testData = recordField(value, 'test_data');
  const timeouts = recordField(value, 'timeouts_ms');
  const evidence = recordField(value, 'evidence');
  const notifications = recordField(value, 'notifications');
  const method = stringField(auth, 'method');
  if (method !== 'microsoft_sso' && method !== 'email_password') {
    throw new ConfigError(`${file} auth.method must be microsoft_sso or email_password`);
  }
  return {
    schema_version: numberField(value, 'schema_version'),
    env_id: envId,
    display_name: stringField(value, 'display_name'),
    app_name: stringField(value, 'app_name'),
    base_url: stringField(value, 'base_url'),
    login_url: optionalString(value, 'login_url'),
    allowed_hosts: stringList(value, 'allowed_hosts'),
    read_only: booleanField(value, 'read_only'),
    allow_destructive_actions: booleanField(value, 'allow_destructive_actions'),
    auth: {
      method,
      sso_button_text: stringField(auth, 'sso_button_text'),
      sso_host: stringField(auth, 'sso_host'),
      tenant_hint: optionalString(auth, 'tenant_hint'),
      username_env: stringField(auth, 'username_env'),
      password_env: stringField(auth, 'password_env'),
      totp_secret_env: optionalString(auth, 'totp_secret_env'),
      storage_state_path: stringField(auth, 'storage_state_path'),
      session_max_age_hours: numberField(auth, 'session_max_age_hours'),
      login_page: {
        heading_text: stringField(login, 'heading_text'),
        email_placeholder: stringField(login, 'email_placeholder'),
        sign_in_button_text: stringField(login, 'sign_in_button_text'),
      },
      post_login_url_pattern: optionalString(auth, 'post_login_url_pattern'),
      post_login_marker: optionalString(auth, 'post_login_marker'),
    },
    roles: roleList(value.roles),
    test_data: {
      prefix: stringField(testData, 'prefix'),
      name_pattern: optionalString(testData, 'name_pattern'),
      cleanup_after_run: booleanField(testData, 'cleanup_after_run'),
      designated_client: optionalString(testData, 'designated_client'),
      designated_cohort: optionalString(testData, 'designated_cohort'),
      test_accounts: accountList(testData),
    },
    timeouts_ms: {
      navigation: numberField(timeouts, 'navigation'),
      action: numberField(timeouts, 'action'),
      assertion: numberField(timeouts, 'assertion'),
      sso_redirect: numberField(timeouts, 'sso_redirect'),
    },
    evidence: {
      screenshot_on_then: booleanField(evidence, 'screenshot_on_then'),
      screenshot_on_failure: booleanField(evidence, 'screenshot_on_failure'),
      full_page: booleanField(evidence, 'full_page'),
      capture_console: booleanField(evidence, 'capture_console'),
      capture_network_failures: booleanField(evidence, 'capture_network_failures'),
      video: captureMode(evidence.video, `${file} evidence.video`),
      trace: captureMode(evidence.trace, `${file} evidence.trace`),
    },
    ignore_console_patterns: optionalStringList(value, 'ignore_console_patterns'),
    ignore_network_patterns: optionalStringList(value, 'ignore_network_patterns'),
    notifications: {
      slack_channel: optionalString(notifications, 'slack_channel'),
      email_to: optionalStringList(notifications, 'email_to'),
    },
  };
}

function captureMode(value: unknown, label: string): CaptureMode {
  if (value === false || value === 'off') return 'off';
  if (value === true || value === 'on') return 'on';
  if (value === 'retain-on-failure' || value === 'on-first-retry') return value;
  throw new ConfigError(`${label} is not a Playwright capture mode`);
}

function roleList(value: unknown): RoleAuth[] {
  if (value == null) return [];
  if (!isRecord(value)) throw new ConfigError('roles must be a mapping of admin and facilitator');
  const roles: RoleAuth[] = [];
  for (const role of ['admin', 'facilitator'] as const) {
    const item = value[role];
    if (!isRecord(item)) continue;
    const method = stringField(item, 'method');
    if (method !== 'microsoft_sso' && method !== 'email_password') {
      throw new ConfigError(`roles.${role}.method must be microsoft_sso or email_password`);
    }
    roles.push({
      role: role as RoleName,
      method,
      username_env: stringField(item, 'username_env'),
      password_env: stringField(item, 'password_env'),
      storage_state_path: stringField(item, 'storage_state_path'),
    });
  }
  return roles;
}

function accountList(testData: Record<string, unknown>): { role: string; username_env: string }[] {
  const value = testData.test_accounts;
  if (value == null) return [];
  if (!Array.isArray(value)) throw new ConfigError('test_data.test_accounts must be a list');
  return value.map((item, index) => {
    if (!isRecord(item)) throw new ConfigError(`test_accounts[${index}] is not a mapping`);
    return { role: stringField(item, 'role'), username_env: stringField(item, 'username_env') };
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordField(source: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = source[key];
  if (!isRecord(value)) throw new ConfigError(`Missing mapping "${key}"`);
  return value;
}

function stringField(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new ConfigError(`Missing string "${key}"`);
  }
  return value;
}

function optionalString(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  if (value == null) return '';
  if (typeof value !== 'string') throw new ConfigError(`"${key}" must be a string`);
  return value;
}

function numberField(source: Record<string, unknown>, key: string): number {
  const value = source[key];
  if (typeof value !== 'number' || Number.isNaN(value)) throw new ConfigError(`Missing number "${key}"`);
  return value;
}

function booleanField(source: Record<string, unknown>, key: string): boolean {
  const value = source[key];
  if (typeof value !== 'boolean') throw new ConfigError(`Missing boolean "${key}"`);
  return value;
}

function stringList(source: Record<string, unknown>, key: string): string[] {
  const value = source[key];
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new ConfigError(`"${key}" must be a list of strings`);
  }
  return value;
}

function optionalStringList(source: Record<string, unknown>, key: string): string[] {
  const value = source[key];
  if (value == null) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new ConfigError(`"${key}" must be a list of strings`);
  }
  return value;
}
