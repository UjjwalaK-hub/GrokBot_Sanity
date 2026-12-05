import type { RunStatus } from '../config/types';

export interface NotifyRequest {
  result: RunStatus;
  env: string;
  runId: string;
  summaryText: string;
  slackChannel: string;
  emailTo: string[];
  evidence: string;
}

export interface NotifyResult {
  enabled: boolean;
  slack: 'disabled' | 'sent' | 'skipped-no-webhook' | 'failed';
  email: 'disabled' | 'recorded' | 'failed';
  emailMessage?: EmailMessage;
  slackError?: string;
}

export interface EmailMessage {
  to: string[];
  subject: string;
  body: string;
  evidence: string;
}

export interface NotifyOptions {
  /** Comma list: slack, email. Empty means off. */
  notify?: string;
  webhookUrl?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Slack and email notifications. Off unless `notify` (QA_NOTIFY) lists a channel.
 * Email is a stub: it builds the message and does not send it.
 */
export async function notifyRun(request: NotifyRequest, options: NotifyOptions = {}): Promise<NotifyResult> {
  const channels = new Set(
    (options.notify ?? '')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0),
  );
  if (channels.size === 0) {
    return { enabled: false, slack: 'disabled', email: 'disabled' };
  }
  const result: NotifyResult = {
    enabled: true,
    slack: channels.has('slack') ? 'skipped-no-webhook' : 'disabled',
    email: 'disabled',
  };
  if (channels.has('slack')) {
    const webhook = options.webhookUrl ?? '';
    if (!webhook) {
      result.slack = 'skipped-no-webhook';
    } else {
      const icon = request.result === 'PASS' ? ':white_check_mark: PASS' : request.result === 'UNSTABLE' ? ':warning: UNSTABLE' : request.result === 'FAIL' ? ':x: FAIL' : ':no_entry: BLOCKED';
      const text = `${icon} ${request.env} ${request.runId}\n${request.summaryText}`;
      try {
        const doFetch = options.fetchImpl ?? fetch;
        const response = await doFetch(webhook, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text }),
        });
        result.slack = response.ok ? 'sent' : 'failed';
        if (!response.ok) result.slackError = `webhook status ${response.status}`;
      } catch (error) {
        result.slack = 'failed';
        result.slackError = error instanceof Error ? error.message : 'webhook failed';
      }
    }
  }
  if (channels.has('email')) {
    const counts = /PASS (\d+) \| FAIL (\d+)/.exec(request.summaryText);
    const pass = counts?.[1] ?? '0';
    const totalMatch = /Scenarios: (\d+)/.exec(request.summaryText);
    const total = totalMatch?.[1] ?? '0';
    const severity = /Severity: (S1 \d+ \| S2 \d+)/.exec(request.summaryText);
    result.email = 'recorded';
    result.emailMessage = {
      to: request.emailTo,
      subject: `[QA ${request.result}] ${request.env} ${request.runId} – ${pass}/${total} pass, ${severity?.[1] ?? 'S1:0 S2:0'}`,
      body: request.summaryText,
      evidence: request.evidence,
    };
  }
  return result;
}
