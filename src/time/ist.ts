const TIME_ZONE = 'Asia/Kolkata';

export interface IstParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
  monthShort: string;
}

export function istParts(date: Date): IstParts {
  const numeric = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const monthShort = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    month: 'short',
  }).format(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    numeric.find((part) => part.type === type)?.value ?? '';
  let hour = pick('hour');
  if (hour === '24') hour = '00';
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour,
    minute: pick('minute'),
    second: pick('second') || '00',
    monthShort,
  };
}

/** `YYYYMMDDHHMMSS` in IST. Used inside `AUTO_SMOKE_<timestamp>`. */
export function dataTimestamp(date: Date): string {
  const p = istParts(date);
  return `${p.year}${p.month}${p.day}${p.hour}${p.minute}${p.second}`;
}

/** `YYYY-MM-DD HH:MM IST` */
export function formatIstStamp(date: Date): string {
  const p = istParts(date);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} IST`;
}

/** `DD Mon YYYY, HH:MM IST` — QA-CORE §7.2 */
export function formatIstSummary(date: Date): string {
  const p = istParts(date);
  return `${p.day} ${p.monthShort} ${p.year}, ${p.hour}:${p.minute} IST`;
}

/** `RUN-{YYYYMMDD}-{HHMM}-{ENV}` in IST. */
export function formatRunId(date: Date, envId: string): string {
  const p = istParts(date);
  return `RUN-${p.year}${p.month}${p.day}-${p.hour}${p.minute}-${envId.toUpperCase()}`;
}

export function formatDuration(totalSeconds: number): { m: number; s: number } {
  const safe = Math.max(0, Math.round(totalSeconds));
  return { m: Math.floor(safe / 60), s: safe % 60 };
}
