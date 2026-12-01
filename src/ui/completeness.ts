/**
 * Vollständigkeit des Formulars: welche Pflichtangaben fehlen, und Platzhalter für die Vorschau.
 * Die Platzhalter landen nur in der Vorschau (nie im gespeicherten Eintrag).
 */
import type { CitationData, CitationType, FieldSpec } from '../citation';
import { formatEntry, formatFootnote } from '../citation';
import type { Person } from '../types';
import { cleanData } from './form-data';
import { shortLabel } from './field-help';

export type Rec = Record<string, unknown>;

const hasText = (v: unknown): boolean => typeof v === 'string' && v.trim() !== '';

export function isFilled(spec: FieldSpec, data: Rec, unknown: ReadonlySet<string>): boolean {
  const key = String(spec.key);
  const v = data[key];
  switch (spec.kind) {
    case 'persons':
      if (Array.isArray(v)) return (v as Person[]).some((p) => hasText(p?.family));
      return !!v && typeof v === 'object' && hasText((v as Person).family);
    case 'date':
      if (unknown.has(key)) return true;
      return !!v && typeof v === 'object' && typeof (v as { year?: number }).year === 'number';
    default:
      return hasText(v);
  }
}

export function missingFields(specs: FieldSpec[], data: Rec, unknown: ReadonlySet<string>): FieldSpec[] {
  return specs.filter((s) => s.required && String(s.key) !== 'vgl' && !isFilled(s, data, unknown));
}

const BOOKISH: ReadonlySet<CitationType> = new Set<CitationType>(['buch', 'sammelband', 'sammelband-beitrag', 'ebook']);

/**
 * Optionale Felder, die in der Praxis fast immer gebraucht werden (Autor/-in, Datum, bei Büchern Ort und Verlag).
 * Sie stehen im Hauptteil des Formulars, zählen aber nicht als Pflichtangabe.
 */
export function isRecommended(type: CitationType, spec: FieldSpec): boolean {
  if (spec.required) return false;
  const key = String(spec.key);
  if (key === 'authors' || key === 'published') return true;
  return BOOKISH.has(type) && (key === 'place' || key === 'publisher');
}

/** Hauptteil (Pflicht und empfohlen, in Zitierreihenfolge) und "Weitere Angaben". */
export function splitRequired(type: CitationType, specs: FieldSpec[]): { primary: FieldSpec[]; optional: FieldSpec[] } {
  return {
    primary: specs.filter((s) => s.required || isRecommended(type, s)),
    optional: specs.filter((s) => !s.required && !isRecommended(type, s)),
  };
}

export function hasOptionalData(optional: FieldSpec[], data: Rec): boolean {
  return optional.some((s) => {
    if (String(s.key) === 'accessed') return false; // vorbelegt mit dem heutigen Datum
    const v = data[String(s.key)];
    if (s.kind === 'persons') return Array.isArray(v) ? (v as Person[]).some((p) => hasText(p?.family)) : !!v && typeof v === 'object' && hasText((v as Person).family);
    if (s.kind === 'date') return !!v && typeof v === 'object' && typeof (v as { year?: number }).year === 'number';
    return hasText(v) || v === true;
  });
}

// Platzhalter-Daten für Felder, die als Datum nicht als Text einsetzbar sind (werden nach dem Formatieren ersetzt).
const SENTINELS: Record<string, { year: number; month: number; day: number }> = {
  published: { year: 1111, month: 11, day: 11 },
  accessed: { year: 2222, month: 12, day: 22 },
  communicationDate: { year: 3333, month: 3, day: 3 },
};
const FALLBACK_SENTINEL = { year: 4444, month: 4, day: 14 };

export interface Preview {
  entry: string;
  foot: string;
  entryWarnings: string[];
  footWarnings: string[];
  /** Alle verwendeten Platzhalter, z. B. "[Titel]". */
  placeholders: string[];
  missing: FieldSpec[];
}

export interface PreviewInput {
  type: CitationType;
  specs: FieldSpec[];
  data: Rec;
  unknown: ReadonlySet<string>;
  keyword: string;
  pages: string;
  figureNumber: number;
}

export function buildPreview(inp: PreviewInput): Preview {
  const cleaned = cleanData(inp.data) as CitationData & Rec;
  const missing = missingFields(inp.specs, inp.data, inp.unknown);
  const placeholders = new Set<string>();
  const dateRepl: [string, string][] = [];
  for (const spec of missing) {
    const key = String(spec.key);
    const ph = `[${shortLabel(spec.label)}]`;
    placeholders.add(ph);
    if (spec.kind === 'persons') {
      cleaned[key] = key === 'interviewee' ? { family: ph } : [{ family: ph }];
    } else if (spec.kind === 'date') {
      const s = SENTINELS[key] ?? FALLBACK_SENTINEL;
      cleaned[key] = { ...s };
      const full = `${String(s.day).padStart(2, '0')}.${String(s.month).padStart(2, '0')}.${s.year}`;
      dateRepl.push([full, ph], [String(s.year), ph]);
    } else {
      cleaned[key] = ph;
    }
  }
  let keyword = inp.keyword.trim();
  if (!keyword && !hasText(cleaned.title)) {
    keyword = '[Stichwort]';
    placeholders.add(keyword);
  } else if (!keyword && /^\[.*\]$/.test(String(cleaned.title ?? ''))) {
    keyword = '[Stichwort]';
    placeholders.add(keyword);
  }
  const opts = { figureNumber: inp.figureNumber };
  const entry = formatEntry(cleaned as CitationData, inp.type, opts);
  const foot = formatFootnote(cleaned as CitationData, inp.type, { ...opts, keyword: keyword || undefined, pages: inp.pages.trim() || undefined });
  const fix = (t: string) => dateRepl.reduce((acc, [from, to]) => acc.split(from).join(to), t);
  return {
    entry: fix(entry.text),
    foot: fix(foot.text),
    entryWarnings: entry.warnings,
    footWarnings: foot.warnings,
    placeholders: [...placeholders],
    missing,
  };
}

/** Zerlegt Text in Stücke; Platzhalter sind markiert. */
export function splitPlaceholders(text: string, placeholders: string[]): { text: string; ph: boolean }[] {
  if (!placeholders.length) return [{ text, ph: false }];
  const sorted = [...placeholders].sort((a, b) => b.length - a.length);
  const re = new RegExp(sorted.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  const out: { text: string; ph: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: text.slice(last, i), ph: false });
    out.push({ text: m[0], ph: true });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), ph: false });
  return out;
}
