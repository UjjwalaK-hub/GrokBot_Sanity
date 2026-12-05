export type EnvId = 'preprod' | 'prod';
export type SuiteMode = 'read-only' | 'writes-data';
export type Priority = 'P1' | 'P2' | 'P3' | 'P4';
export type RunStatus = 'PASS' | 'FAIL' | 'BLOCKED' | 'UNSTABLE';
export type ScenarioStatus = 'PASS' | 'FAIL' | 'FLAKY' | 'BLOCKED' | 'SKIPPED';
export type Severity = 'S1' | 'S2' | 'S3' | 'S4';
export type CaptureMode = 'off' | 'on' | 'retain-on-failure' | 'on-first-retry';
export type RoleId = 'admin' | 'facilitator';
export type DataTag = 'smoke' | 'sanity' | 'orchestration';
export type AuthMethod = 'microsoft_sso' | 'email_password';
export type SafetyReason = 'DRY_RUN' | 'READ_ONLY' | 'PROD' | null;

export interface LoginPageConfig {
  heading_text: string;
  email_placeholder: string;
  sign_in_button_text: string;
}

export interface RoleCredential {
  id: RoleId;
  username_env: string;
  password_env: string;
  totp_secret_env: string;
  storage_state_path: string;
}

export interface SafetyFlags {
  writes_disabled: boolean;
  writes_disabled_by_flag: boolean;
  dry_run: boolean;
  read_only_flag: boolean;
  prod_writes_allowed: boolean;
  reason: SafetyReason;
}

export interface ProdWriteTarget {
  client_env: string;
  cohort_env: string;
  /** Values from the environment. Empty until the owner sets them. */
  client: string;
  cohort: string;
  /** Unconfirmed until the owner replaces the placeholder. Prod writes stay blocked. */
  request_marker: string;
}

export interface EnvAuth {
  method: AuthMethod;
  methods: AuthMethod[];
  sso_button_text: string;
  sso_host: string;
  tenant_hint: string;
  username_env: string;
  password_env: string;
  totp_secret_env: string;
  storage_state_path: string;
  session_max_age_hours: number;
  login_path: string;
  login_page: LoginPageConfig;
  post_login_url_pattern: string;
  post_login_marker: string;
  roles: RoleCredential[];
}

export interface EnvConfig {
  schema_version: number;
  env_id: EnvId;
  display_name: string;
  app_name: string;
  base_url: string;
  allowed_hosts: string[];
  read_only: boolean;
  allow_destructive_actions: boolean;
  auth: EnvAuth;
  safety: SafetyFlags;
  prod_writes: ProdWriteTarget;
  test_data: {
    prefix: string;
    name_pattern: string;
    cleanup_after_run: boolean;
    prefixes_by_tag: Record<DataTag, string>;
    test_accounts: { role: string; username_env: string }[];
  };
  timeouts_ms: {
    navigation: number;
    action: number;
    assertion: number;
    sso_redirect: number;
  };
  evidence: {
    screenshot_on_then: boolean;
    screenshot_on_failure: boolean;
    full_page: boolean;
    capture_console: boolean;
    capture_network_failures: boolean;
    video: CaptureMode;
    trace: CaptureMode;
  };
  ignore_console_patterns: string[];
  ignore_network_patterns: string[];
  notifications: {
    slack_channel: string;
    email_to: string[];
  };
}

export interface SuiteEntry {
  id: string;
  file: string;
  title: string;
  env_allow: string[];
  mode: SuiteMode;
  tags: string[];
  priority: Priority;
  enabled: boolean;
  owner: string;
  stop_on_s1: boolean;
  timeout_min: number;
  depends_on: string[];
  registryIndex: number;
}

export interface SelectionDef {
  tags_any: string[];
  ids: string[];
  env?: string;
  all_enabled: boolean;
}

export interface Registry {
  schema_version: number;
  defaults: {
    priority_order: string[];
    continue_on_failure: boolean;
    stop_on_s1: boolean;
    timeout_min: number;
  };
  suites: SuiteEntry[];
  selections: Record<string, SelectionDef>;
}

/** QA-CORE §7.1 scenario block. */
export interface ScenarioResult {
  run_id: string;
  suite_id: string;
  scenario_no: number;
  scenario: string;
  example_row: number | null;
  env: string;
  status: ScenarioStatus;
  severity: Severity | null;
  failed_step: string | null;
  expected: string | null;
  actual: string | null;
  reason_code: string | null;
  console_errors: number;
  network_failures: string[];
  evidence: string;
  duration_s: number;
  notes: string;
}
