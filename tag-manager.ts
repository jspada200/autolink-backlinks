/** Words the user can keep out of auto-linking, or add as extra backlinks. */

export interface TagTerm {
  /** Lookup key: the word or phrase that triggers a link. */
  trigger: string;
  /** Text inserted inside [[ ]]. */
  target: string;
}

export type TermStatus = "added" | "duplicate" | "empty" | "invalid";

export interface TermChange {
  terms: string[];
  status: TermStatus;
  term: string;
}

export const TAGGABLE_PREVIEW_LIMIT = 40;
const MAX_TERM_LENGTH = 200;

export function normalizeTerm(value: string, caseSensitive: boolean): string {
  const collapsed = value.replace(/\s+/g, " ").trim();
  return caseSensitive ? collapsed : collapsed.toLowerCase();
}

export function prepareTerm(raw: string): { term: string; status: "ok" | "empty" | "invalid" } {
  let value = raw.replace(/\s+/g, " ").trim();
  const wiki = value.match(/^\[\[([^\]|#]+?)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]$/);
  if (wiki?.[1]) {
    value = wiki[1].replace(/\s+/g, " ").trim();
  }
  if (!value) return { term: "", status: "empty" };
  if (value.length > MAX_TERM_LENGTH || /[\[\]|#]/.test(value)) {
    return { term: value, status: "invalid" };
  }
  return { term: value, status: "ok" };
}

export function addTerm(terms: readonly string[], raw: string, caseSensitive: boolean): TermChange {
  const prepared = prepareTerm(raw);
  if (prepared.status !== "ok") {
    return { terms: [...terms], status: prepared.status, term: prepared.term };
  }
  const key = normalizeTerm(prepared.term, caseSensitive);
  const duplicate = terms.some((existing) => normalizeTerm(existing, caseSensitive) === key);
  if (duplicate) {
    return { terms: [...terms], status: "duplicate", term: prepared.term };
  }
  return { terms: [...terms, prepared.term], status: "added", term: prepared.term };
}

export function removeTerm(terms: readonly string[], raw: string, caseSensitive: boolean): string[] {
  const prepared = prepareTerm(raw);
  const key = normalizeTerm(prepared.status === "ok" ? prepared.term : raw, caseSensitive);
  if (!key) return [...terms];
  return terms.filter((existing) => normalizeTerm(existing, caseSensitive) !== key);
}

export function isExcludedTerm(
  phrase: string,
  excluded: readonly string[],
  caseSensitive: boolean
): boolean {
  const key = normalizeTerm(phrase, caseSensitive);
  if (!key) return false;
  return excluded.some((term) => normalizeTerm(term, caseSensitive) === key);
}

export function sanitizeTermList(value: unknown, caseSensitive: boolean): string[] {
  if (!Array.isArray(value)) return [];
  let terms: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const change = addTerm(terms, entry, caseSensitive);
    if (change.status === "added") terms = change.terms;
  }
  return terms;
}

/**
 * Vault titles, aliases, and placeholders are copied in, then custom backlinks
 * are added and excluded words are removed. Exclusion wins, including over a
 * custom backlink and over an alias such as "get".
 */
export function applyTagRules(
  index: ReadonlyMap<string, string>,
  extraTerms: readonly string[],
  excludedTerms: readonly string[],
  caseSensitive: boolean
): Map<string, string> {
  const result = new Map(index);
  for (const raw of extraTerms) {
    const prepared = prepareTerm(raw);
    if (prepared.status !== "ok") continue;
    if (isExcludedTerm(prepared.term, excludedTerms, caseSensitive)) continue;
    const key = normalizeTerm(prepared.term, caseSensitive);
    if (!result.has(key)) result.set(key, prepared.term);
  }
  for (const key of [...result.keys()]) {
    if (isExcludedTerm(key, excludedTerms, caseSensitive)) result.delete(key);
  }
  return result;
}

export function resolveLinkTarget(
  phrase: string,
  index: ReadonlyMap<string, string>,
  excludedTerms: readonly string[],
  caseSensitive: boolean
): string | null {
  const key = normalizeTerm(phrase, caseSensitive);
  if (!key || isExcludedTerm(key, excludedTerms, caseSensitive)) return null;
  return index.get(key) ?? null;
}

export function listTaggableTerms(index: ReadonlyMap<string, string>): TagTerm[] {
  const terms: TagTerm[] = [];
  for (const [trigger, target] of index) {
    terms.push({ trigger, target });
  }
  terms.sort((a, b) => a.trigger.localeCompare(b.trigger) || a.target.localeCompare(b.target));
  return terms;
}

export function filterTaggableTerms(
  terms: readonly TagTerm[],
  query: string,
  limit = TAGGABLE_PREVIEW_LIMIT
): { matches: TagTerm[]; total: number } {
  const needle = normalizeTerm(query, false);
  const filtered = needle
    ? terms.filter(
        (term) => term.trigger.toLowerCase().includes(needle) || term.target.toLowerCase().includes(needle)
      )
    : [...terms];
  return { matches: filtered.slice(0, Math.max(0, limit)), total: filtered.length };
}

export function exclusionMessage(change: TermChange): string {
  switch (change.status) {
    case "added":
      return `Excluded "${change.term}" from auto-linking`;
    case "duplicate":
      return `"${change.term}" is already excluded`;
    case "empty":
      return "Enter a word or phrase to exclude";
    case "invalid":
      return "That word can't be excluded. Remove brackets, #, and |.";
    default: {
      const exhaustive: never = change.status;
      return exhaustive;
    }
  }
}

export function backlinkMessage(change: TermChange): string {
  switch (change.status) {
    case "added":
      return `Added "${change.term}" as a backlink`;
    case "duplicate":
      return `"${change.term}" is already a backlink`;
    case "empty":
      return "Enter a word or phrase to link";
    case "invalid":
      return "That backlink can't be added. Remove brackets, #, and |.";
    default: {
      const exhaustive: never = change.status;
      return exhaustive;
    }
  }
}
