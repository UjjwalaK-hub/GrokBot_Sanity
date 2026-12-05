import type { ParsedStep } from '../gherkin/parse';

export interface RecordMention {
  value: string;
  reason: string;
}

const NAME_FIELD = /name|title|identifier|email/i;
const EXEMPT_FIELD = /description|date|time|notes|comment|search|password/i;

/**
 * Record names a step would type or target. Description, dates, headings,
 * buttons, and validation copy are not identifiers. An explicit empty field
 * (the validation scenario) is not record creation.
 */
export function recordMentions(step: Pick<ParsedStep, 'text' | 'table'>): RecordMention[] {
  const text = step.text.trim();
  const mentions: RecordMention[] = [];

  const fill = /^I fill "([^"]+)" with "([^"]*)"$/i.exec(text);
  if (fill) {
    const field = fill[1] ?? '';
    const value = fill[2] ?? '';
    if (NAME_FIELD.test(field) && !EXEMPT_FIELD.test(field) && value !== '') {
      mentions.push({ value, reason: `field "${field}"` });
    }
    return mentions;
  }

  if (/^I leave ".+" empty$/i.test(text)) return mentions;
  if (/^I fill ".+" with a date \d+ days from today$/i.test(text)) return mentions;
  if (/^I type ".+" into the search field$/i.test(text)) return mentions;

  const named = /^(?:a )?(?:journey|cohort|user|participant)s? named "([^"]+)"/i.exec(text);
  if (named?.[1]) mentions.push({ value: named[1], reason: 'named record' });

  const see = /^I should (?:not )?see the (?:journey|cohort) "([^"]+)"/i.exec(text);
  if (see?.[1]) mentions.push({ value: see[1], reason: 'list target' });

  const open = /^I open the (?:journey|cohort) "([^"]+)"$/i.exec(text);
  if (open?.[1]) mentions.push({ value: open[1], reason: 'open target' });

  const del = /^I delete the (?:journey|cohort) "([^"]+)"/i.exec(text);
  if (del?.[1]) mentions.push({ value: del[1], reason: 'delete target' });

  const selected = /^I select "([^"]+)" in "([^"]+)"$/i.exec(text);
  if (selected) {
    const value = selected[1] ?? '';
    const field = selected[2] ?? '';
    if (NAME_FIELD.test(field) || /journey|cohort/i.test(field)) {
      mentions.push({ value, reason: `selection "${field}"` });
    }
  }

  if (/^I add the participants:?$/i.test(text) && step.table.length > 1) {
    const header = step.table[0]?.map((cell) => cell.toLowerCase()) ?? [];
    const emailCol = header.findIndex((cell) => cell === 'email' || cell.includes('email'));
    if (emailCol >= 0) {
      for (const row of step.table.slice(1)) {
        const value = row[emailCol] ?? '';
        if (value) mentions.push({ value, reason: 'participant email' });
      }
    }
  }

  return mentions;
}

export function hasTestDataPrefix(value: string, prefix: string): boolean {
  if (!prefix) return false;
  return value.toLowerCase().startsWith(prefix.toLowerCase());
}

export function includesRunId(value: string): boolean {
  return value.includes('{run_id}') || value.includes('{stamp}') || /AUTO_(SMOKE|ORCH)_\d{8}T/.test(value) || /RUN-\d{8}-\d{4}-/i.test(value);
}
