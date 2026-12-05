import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { isSlackConfigured, postSlack } from './slack';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('slack webhook', () => {
  it('does not call the network for an empty url', async () => {
    let called = false;
    globalThis.fetch = async () => {
      called = true;
      return new Response('ok');
    };
    const result = await postSlack('', 'STUDIO PRE-PROD: HEALTHY');
    assert.equal(result.posted, false);
    assert.equal(called, false);
  });

  it('does not call the network for a placeholder url', async () => {
    let called = false;
    globalThis.fetch = async () => {
      called = true;
      return new Response('ok');
    };
    const result = await postSlack('https://PLACEHOLDER_SLACK_WEBHOOK_URL', 'STUDIO PRE-PROD: HEALTHY');
    assert.equal(result.posted, false);
    assert.match(result.reason, /placeholder/i);
    assert.equal(called, false);
  });

  it('posts text when a non-placeholder https url is configured', async () => {
    const seen: string[] = [];
    globalThis.fetch = async (input, init) => {
      seen.push(String(input));
      seen.push(String(init?.body));
      return new Response('ok');
    };
    const result = await postSlack('https://example.com/hooks/studio-qa', 'STUDIO PRE-PROD: HEALTHY');
    assert.equal(result.posted, true);
    assert.equal(seen[0], 'https://example.com/hooks/studio-qa');
    assert.match(seen[1] ?? '', /STUDIO PRE-PROD: HEALTHY/);
    assert.equal(isSlackConfigured('https://hooks.slack.com/services/T00/B00/PLACEHOLDER'), false);
  });
});
