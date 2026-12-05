import { isPlaceholder, readEnv } from '../config/env';
import { After, Before } from './bdd';

Before({ tags: '@mutates' }, async ({ $testInfo }) => {
  const env = readEnv();
  if (env.readOnly) {
    $testInfo.annotations.push({
      type: 'READ_ONLY',
      description: 'READ_ONLY: create and publish steps are disabled',
    });
    $testInfo.skip(true, 'READ_ONLY: create and publish steps are disabled');
  }
  if (isPlaceholder(env.testClientName)) {
    $testInfo.annotations.push({
      type: 'TEST_CLIENT',
      description: 'TEST_CLIENT_NAME is not set',
    });
    $testInfo.skip(true, 'TEST_CLIENT_NAME is not set. Refusing to create data outside a designated test client.');
  }
});

After(async ({ $testInfo }) => {
  if ($testInfo.retry > 0 && $testInfo.status === 'passed') {
    $testInfo.annotations.push({ type: 'FLAKY', description: 'Passed on retry' });
  }
});
