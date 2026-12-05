import { isSuiteConfigured, readEnv } from './config/env';
import { publishVerdict } from './utils/publish-verdict';

export default async function globalSetup(): Promise<void> {
  const env = readEnv();
  if (isSuiteConfigured(env)) return;
  const published = await publishVerdict({
    envName: env.envName,
    configured: false,
    passed: 0,
    criticalFailed: 0,
    otherFailed: 0,
    flaky: 0,
    skipped: 0,
    configGaps: 0,
  }, []);
  throw new Error(`${published.line} — set BASE_URL and role credentials. No browser was launched.`);
}
