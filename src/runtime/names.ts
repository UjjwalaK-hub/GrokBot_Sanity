import type { DataTag } from '../config/types';

/**
 * Data prefixes by tag. Smoke and sanity share AUTO_SMOKE_.
 * @orchestration is reserved and is not shipped as a suite.
 */
export const TAG_DATA_PREFIX = {
  smoke: 'AUTO_SMOKE_',
  sanity: 'AUTO_SMOKE_',
  orchestration: 'AUTO_ORCH_',
} as const satisfies Record<DataTag, string>;

const STAMPED = /^AUTO_(SMOKE|ORCH)_(\d{8}T\d{9}Z)$/;

export function prefixForTag(tag: string): string {
  const key = tag.replace(/^@/, '').toLowerCase();
  if (key === 'smoke' || key === 'sanity' || key === 'orchestration') return TAG_DATA_PREFIX[key];
  throw new Error(`No data prefix is registered for @${key}`);
}

/** UTC timestamp safe inside a record name: 20261205T154700123Z */
export function nameStamp(now = new Date()): string {
  const iso = now.toISOString();
  const [date, time] = iso.split('T');
  if (!date || !time) throw new Error('Could not format the data timestamp');
  const day = date.replaceAll('-', '');
  const clock = time.replaceAll(':', '').replace('.', '');
  return `${day}T${clock}`;
}

export function entityName(tag: DataTag, now = new Date()): string {
  return `${TAG_DATA_PREFIX[tag]}${nameStamp(now)}`;
}

export function stampOf(name: string): string | null {
  return STAMPED.exec(name)?.[2] ?? null;
}

export function staleNames(names: readonly string[], currentStamp: string): string[] {
  return names.filter((name) => {
    const stamp = stampOf(name);
    return stamp !== null && stamp < currentStamp;
  });
}
