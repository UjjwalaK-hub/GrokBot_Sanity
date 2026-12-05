import type { Registry } from '../config/types';

export interface SelectionQuery {
  raw: string;
  usageError: string | null;
  includeAll: boolean;
  ids: string[];
  tagsAny: string[];
  envLimit: string | null;
  /** Tokens that are not ids, tags, or a known selection name. */
  unknownTokens: string[];
}

export function parseSelection(raw: string, registry: Registry): SelectionQuery {
  const text = raw.trim();
  const empty: SelectionQuery = {
    raw: text,
    usageError: null,
    includeAll: false,
    ids: [],
    tagsAny: [],
    envLimit: null,
    unknownTokens: [],
  };
  if (!text) {
    return {
      ...empty,
      usageError:
        'Selection is required. Use smoke, prod_health, full_preprod, all, a suite id (PRD-001), or a tag (@smoke).',
    };
  }
  const namedKey = Object.keys(registry.selections).find((key) => key.toLowerCase() === text.toLowerCase());
  if (namedKey) {
    const named = registry.selections[namedKey];
    if (!named) return { ...empty, usageError: `Unknown selection "${text}"` };
    if (named.all_enabled || (named.ids.length === 0 && named.tags_any.length === 0)) {
      return { ...empty, includeAll: true, envLimit: named.env ?? null };
    }
    return {
      ...empty,
      includeAll: false,
      ids: named.ids.map(normalizeId),
      tagsAny: named.tags_any,
      envLimit: named.env ?? null,
    };
  }
  if (text.toLowerCase() === 'all') return { ...empty, includeAll: true };

  const tokens = text.split(/[,\s]+/).filter((token) => token.length > 0);
  const ids: string[] = [];
  const tagsAny: string[] = [];
  const unknownTokens: string[] = [];
  for (const token of tokens) {
    if (token.startsWith('@')) tagsAny.push(token);
    else if (/^(SMK|SAN|PRD)-\d+$/i.test(token)) ids.push(normalizeId(token));
    else unknownTokens.push(token);
  }
  if (unknownTokens.length > 0) {
    return {
      ...empty,
      unknownTokens,
      usageError: `Unknown selection "${unknownTokens.join(', ')}". Use smoke, prod_health, full_preprod, all, a suite id, or a @tag.`,
    };
  }
  if (ids.length === 0 && tagsAny.length === 0) {
    return { ...empty, usageError: `Could not read selection "${text}"` };
  }
  return { ...empty, ids, tagsAny };
}

export function normalizeId(id: string): string {
  const match = /^(SMK|SAN|PRD)-(\d+)$/i.exec(id.trim());
  if (!match) return id.trim();
  return `${(match[1] ?? '').toUpperCase()}-${match[2] ?? ''}`;
}

export function selectionMatches(input: {
  query: SelectionQuery;
  id: string;
  tags: string[];
}): boolean {
  if (input.query.includeAll) return true;
  const idHit = input.query.ids.some((id) => id.toLowerCase() === input.id.toLowerCase());
  const tagSet = new Set(input.tags.map((tag) => tag.toLowerCase()));
  const tagHit = input.query.tagsAny.some((tag) => tagSet.has(tag.toLowerCase()));
  if (input.query.ids.length > 0 && input.query.tagsAny.length > 0) return idHit || tagHit;
  if (input.query.ids.length > 0) return idHit;
  return tagHit;
}
