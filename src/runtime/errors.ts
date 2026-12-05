import type { Severity } from '../config/types';

export interface QaFailureDetail {
  status: 'FAIL' | 'BLOCKED';
  reasonCode: string;
  severity: Severity;
  message: string;
  expected?: string;
  actual?: string;
  stopRun?: boolean;
}

export class QaBlockedError extends Error {
  readonly qaStatus = 'BLOCKED' as const;
  constructor(readonly detail: QaFailureDetail) {
    super(`BLOCKED ${detail.reasonCode}: ${detail.message}`);
    this.name = 'QaBlockedError';
  }
}

export class QaAssertionError extends Error {
  readonly qaStatus = 'FAIL' as const;
  constructor(readonly detail: QaFailureDetail) {
    super(`FAIL ${detail.reasonCode}: ${detail.message}`);
    this.name = 'QaAssertionError';
  }
}

export function isQaError(error: unknown): error is QaBlockedError | QaAssertionError {
  return error instanceof QaBlockedError || error instanceof QaAssertionError;
}
