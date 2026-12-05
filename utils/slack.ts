export type SlackResult = {
  posted: boolean;
  reason: string;
};

export function isSlackConfigured(webhookUrl: string | undefined): boolean {
  if (!webhookUrl) return false;
  const value = webhookUrl.trim();
  if (!value) return false;
  if (/placeholder/i.test(value)) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function slackText(line: string, counts: string, report: string): string {
  return [line, counts, `Report: ${report}`].join('\n');
}

export async function postSlack(webhookUrl: string, text: string): Promise<SlackResult> {
  if (!isSlackConfigured(webhookUrl)) {
    return { posted: false, reason: 'SLACK_WEBHOOK_URL empty or placeholder' };
  }
  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return { posted: false, reason: `webhook responded ${response.status}` };
    }
    return { posted: true, reason: 'posted' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error';
    return { posted: false, reason: `webhook request failed: ${message}` };
  }
}
