import { config as loadEnv } from 'dotenv';

loadEnv({ quiet: true });

export type SuiteEnv = {
  envName: string;
  baseUrl: string;
  testClientName: string;
  adminEmail: string;
  adminPassword: string;
  facilitatorEmail: string;
  facilitatorPassword: string;
  slackWebhookUrl: string;
  reportUrl: string;
  simActivityName: string;
  mediaSearchTerm: string;
  readOnly: boolean;
  production: boolean;
};

const PLACEHOLDER_BASE_URL = 'https://PLACEHOLDER_PREPROD_BASE_URL';

const BARE_MARKERS = new Set([
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD',
  'FACILITATOR_EMAIL',
  'FACILITATOR_PASSWORD',
  'TEST_CLIENT_NAME',
  'SIM_ACTIVITY_NAME',
  'MEDIA_SEARCH_TERM',
]);

export function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/placeholder/i.test(trimmed)) return true;
  return BARE_MARKERS.has(trimmed);
}

export function isProductionEnvironment(name: string): boolean {
  const normalized = name.trim().toLowerCase().replace(/[\s_]/g, '-');
  if (normalized.includes('pre-prod') || normalized.includes('preprod') || normalized.startsWith('pre-')) {
    return false;
  }
  return normalized === 'prod' || normalized === 'production';
}

function truthy(source: NodeJS.ProcessEnv, name: string): boolean {
  return ['1', 'true', 'yes'].includes((source[name] ?? '').trim().toLowerCase());
}

export function isReadOnlyFlag(source: NodeJS.ProcessEnv): boolean {
  return truthy(source, 'READ_ONLY') || truthy(source, 'DRY_RUN');
}

export function envFrom(source: NodeJS.ProcessEnv): SuiteEnv {
  const envName = (source.ENV_NAME ?? 'PRE-PROD').trim() || 'PRE-PROD';
  return {
    envName,
    baseUrl: (source.BASE_URL ?? PLACEHOLDER_BASE_URL).trim() || PLACEHOLDER_BASE_URL,
    testClientName: (source.TEST_CLIENT_NAME ?? 'PLACEHOLDER_TEST_CLIENT').trim(),
    adminEmail: (source.ADMIN_EMAIL ?? 'ADMIN_EMAIL').trim(),
    adminPassword: (source.ADMIN_PASSWORD ?? 'ADMIN_PASSWORD').trim(),
    facilitatorEmail: (source.FACILITATOR_EMAIL ?? 'FACILITATOR_EMAIL').trim(),
    facilitatorPassword: (source.FACILITATOR_PASSWORD ?? 'FACILITATOR_PASSWORD').trim(),
    slackWebhookUrl: (source.SLACK_WEBHOOK_URL ?? '').trim(),
    reportUrl: (source.REPORT_URL ?? 'https://PLACEHOLDER_REPORT_URL').trim(),
    simActivityName: (source.SIM_ACTIVITY_NAME ?? 'PLACEHOLDER_SIM_ACTIVITY').trim(),
    mediaSearchTerm: (source.MEDIA_SEARCH_TERM ?? 'PLACEHOLDER_MEDIA_ASSET').trim(),
    readOnly: isReadOnlyFlag(source),
    production: isProductionEnvironment(envName),
  };
}

export function isSuiteConfigured(env: SuiteEnv): boolean {
  return !isPlaceholder(env.baseUrl)
    && !isPlaceholder(env.adminEmail)
    && !isPlaceholder(env.adminPassword)
    && !isPlaceholder(env.facilitatorEmail)
    && !isPlaceholder(env.facilitatorPassword);
}

export function reportLink(env: SuiteEnv): string {
  if (isPlaceholder(env.reportUrl)) return 'not configured';
  return env.reportUrl;
}

export function readEnv(): SuiteEnv {
  return envFrom(process.env);
}
