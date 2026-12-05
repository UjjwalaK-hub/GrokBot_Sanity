import { istParts } from '../time/ist';

/** ISO-8601 date, N days from today in IST. TODO(user): confirm the date widget's format. */
export function isoDateFromToday(days: number, now = new Date()): string {
  const parts = istParts(now);
  const utc = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + days));
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const day = String(utc.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function interpolate(text: string, runId: string, suiteId: string, timestamp = ''): string {
  const prefix = timestamp ? `AUTO_SMOKE_${timestamp}` : 'AUTO_SMOKE_{timestamp}';
  return text
    .replaceAll('{run_id}', runId)
    .replaceAll('{suite_id}', suiteId)
    .replaceAll('{timestamp}', timestamp || '{timestamp}')
    .replaceAll('{data_prefix}', prefix);
}
