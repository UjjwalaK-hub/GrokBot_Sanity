import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { envFrom, isPlaceholder, isProductionEnvironment, isReadOnlyFlag, isSuiteConfigured } from '../config/env';
import { assertAutomationLabel, assertSyntheticMember, buildLabel, syntheticMemberEmail } from './safety';

describe('environment safety', () => {
  it('treats pre-prod as a non-production name', () => {
    assert.equal(isProductionEnvironment('PRE-PROD'), false);
    assert.equal(isProductionEnvironment('preprod'), false);
    assert.equal(isProductionEnvironment('PROD'), true);
    assert.equal(isProductionEnvironment('production'), true);
  });

  it('recognises placeholder credentials', () => {
    assert.equal(isPlaceholder('ADMIN_EMAIL'), true);
    assert.equal(isPlaceholder('https://PLACEHOLDER_PREPROD_BASE_URL'), true);
    assert.equal(isPlaceholder('qa.admin@example.com'), false);
  });

  it('turns either read-only flag on', () => {
    assert.equal(isReadOnlyFlag({ READ_ONLY: 'true' }), true);
    assert.equal(isReadOnlyFlag({ DRY_RUN: 'yes' }), true);
    assert.equal(isReadOnlyFlag({}), false);
  });

  it('requires both roles and a real base url', () => {
    const missing = envFrom({});
    assert.equal(isSuiteConfigured(missing), false);
    const ready = envFrom({
      BASE_URL: 'https://studio.example.com',
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: 'admin-secret',
      FACILITATOR_EMAIL: 'facilitator@example.com',
      FACILITATOR_PASSWORD: 'facilitator-secret',
    });
    assert.equal(isSuiteConfigured(ready), true);
    assert.equal(ready.production, false);
  });
});

describe('labelled data', () => {
  it('builds names the cleanup guard will accept', () => {
    const label = buildLabel('journey', 1710000000000, 1);
    assert.equal(label, 'AUTO_SMOKE_1710000000000_1_journey');
    assert.doesNotThrow(() => assertAutomationLabel(label));
  });

  it('refuses to mutate a real journey name', () => {
    assert.throws(() => assertAutomationLabel('Onboarding journey'), /AUTO_SMOKE_/);
  });

  it('only allows synthetic example.com members', () => {
    const email = syntheticMemberEmail(1710000000000);
    assert.equal(email, 'auto.smoke.1710000000000@example.com');
    assert.doesNotThrow(() => assertSyntheticMember(email));
    assert.throws(() => assertSyntheticMember('learner@company.com'), /example.com/);
  });
});
