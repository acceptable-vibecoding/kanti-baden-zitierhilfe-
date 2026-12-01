import type { DateParts, SourceData, SourceType } from '../types';

export interface ResolveOptions {
  /** Injizierbare Uhr (Tests). */
  now?: () => Date;
  /** Injizierbares fetch (Tests). */
  fetchImpl?: typeof fetch;
  /** Timeout pro Anfrage in ms (Standard 8000). */
  timeoutMs?: number;
  /** Abbruch durch die UI. */
  signal?: AbortSignal;
}

export interface Ctx {
  now: () => Date;
  fetchImpl: typeof fetch;
  timeoutMs: number;
  signal?: AbortSignal;
}

export function makeCtx(opts: ResolveOptions = {}): Ctx {
  return {
    now: opts.now ?? (() => new Date()),
    fetchImpl: opts.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a)),
    timeoutMs: opts.timeoutMs ?? 8000,
    signal: opts.signal,
  };
}

/**
 * Führt `work` mit hartem Zeitbudget aus. Nach `ms` wird `fallback` zurückgegeben und das Signal der
 * Arbeit abgebrochen (laufende Anfragen werden beendet). Scheitert `work`, gilt ebenfalls `fallback`.
 * Ein Abbruch durch `parent` (Abbruch der UI) wirkt wie ein Timeout.
 */
export function withBudget<T>(
  ms: number,
  fallback: T,
  work: (signal: AbortSignal) => Promise<T>,
  parent?: AbortSignal,
): Promise<T> {
  const ac = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish: (v: T) => void = () => undefined;
  const onParent = () => finish(fallback);
  const timeout = new Promise<T>((resolve) => {
    finish = (v) => {
      ac.abort();
      resolve(v);
    };
    timer = setTimeout(() => finish(fallback), ms);
    if (parent?.aborted) finish(fallback);
    else parent?.addEventListener('abort', onParent, { once: true });
  });
  const run = work(ac.signal).catch(() => fallback);
  return Promise.race([run, timeout]).finally(() => {
    clearTimeout(timer);
    parent?.removeEventListener('abort', onParent);
  });
}

export function todayParts(now: Date): { year: number; month: number; day: number } {
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

export function emptySource(type: SourceType, now: Date): SourceData {
  return { type, authors: [], accessed: todayParts(now), warnings: [], confidence: {} };
}

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  hellip: '…', laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  bdquo: '„', sbquo: '‚', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü',
  szlig: 'ß', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç',
  copy: '©', reg: '®', shy: '', zwnj: '', zwj: '', middot: '·', bull: '•', euro: '€',
};

/** Dekodiert HTML-Entities (auch doppelt kodierte wie &amp;#8211;). */
export function decodeEntities(input: string): string {
  let s = input;
  for (let i = 0; i < 2; i++) {
    const next = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return m;
        try {
          return String.fromCodePoint(code);
        } catch {
          return m;
        }
      }
      return e in NAMED ? NAMED[e] : m;
    });
    if (next === s) break;
    s = next;
  }
  return s;
}

/** Entities dekodieren, Tags entfernen, Whitespace normalisieren. */
export function cleanText(input: unknown): string {
  if (input == null) return '';
  let s = typeof input === 'string' ? input : String(input);
  s = decodeEntities(s);
  s = s.replace(/<[^>]*>/g, ' ');
  s = s.replace(/[​-‍⁠﻿­]/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

/** Füllt nur fehlende Felder von `base` mit Werten aus `other`. */
export function fillGaps(base: SourceData, other: SourceData): SourceData {
  const out: SourceData = { ...base, confidence: { ...base.confidence }, warnings: [...base.warnings] };
  const keys: (keyof SourceData)[] = [
    'title', 'subtitle', 'containerTitle', 'publisher', 'place', 'edition', 'published',
    'updated', 'volume', 'issue', 'pages', 'doi', 'isbn', 'url', 'siteName', 'duration', 'platform',
  ];
  for (const k of keys) {
    if (out[k] === undefined && other[k] !== undefined) {
      (out as unknown as Record<string, unknown>)[k] = other[k];
      if (other.confidence[k]) out.confidence[k] = other.confidence[k];
    }
  }
  if (out.authors.length === 0 && other.authors.length) {
    out.authors = other.authors;
    if (other.confidence.authors) out.confidence.authors = other.confidence.authors;
  }
  if (!out.editors?.length && other.editors?.length) out.editors = other.editors;
  return out;
}

export function addWarning(s: SourceData, w: string): void {
  if (!s.warnings.includes(w)) s.warnings.push(w);
}

export function isEmptyDate(d?: DateParts): boolean {
  return !d || d.year === undefined;
}

/** Bindestrich in Seitenbereichen durch Halbgeviertstrich ersetzen. */
export function normalizePages(p: string | undefined): string | undefined {
  if (!p) return undefined;
  const s = cleanText(p).replace(/\s*[-–—]+\s*/g, '–');
  return s || undefined;
}
