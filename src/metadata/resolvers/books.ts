import type { SourceData } from '../../types';
import { parseDate } from '../dates';
import { fetchJson } from '../http';
import { parseAuthors } from '../names';
import { GOOGLE_BOOKS, OPENLIBRARY_BOOKS } from '../proxies';
import { addWarning, cleanText, emptySource, fillGaps, type Ctx } from '../util';

type J = any;

export function parseOpenLibrary(json: J, isbn: string, now: Date): SourceData | null {
  const b = json?.[`ISBN:${isbn}`] ?? (json && Object.values(json)[0]);
  if (!b || typeof b !== 'object') return null;
  const src = emptySource('buch', now);
  if (b.title) {
    src.title = cleanText(b.title);
    src.confidence.title = 'high';
  }
  if (b.subtitle) src.subtitle = cleanText(b.subtitle);
  src.authors = parseAuthors((b.authors ?? []).map((a: J) => a?.name).filter(Boolean));
  if (src.authors.length) src.confidence.authors = 'high';
  const pub = b.publishers?.[0]?.name;
  if (pub) src.publisher = cleanText(pub);
  const place = b.publish_places?.[0]?.name;
  if (place) src.place = cleanText(place);
  const d = parseDate(b.publish_date, now);
  if (d) {
    src.published = { year: d.year };
    src.confidence.published = 'high';
  }
  src.isbn = isbn;
  if (b.url) src.url = undefined; // OpenLibrary-Link ist keine Quellenangabe
  return src;
}

export function parseGoogleBooks(json: J, isbn: string, now: Date): SourceData | null {
  const v = json?.items?.[0]?.volumeInfo;
  if (!v) return null;
  const src = emptySource('buch', now);
  if (v.title) {
    src.title = cleanText(v.title);
    src.confidence.title = 'high';
  }
  if (v.subtitle) src.subtitle = cleanText(v.subtitle);
  src.authors = parseAuthors(v.authors ?? []);
  if (src.authors.length) src.confidence.authors = 'high';
  if (v.publisher) src.publisher = cleanText(v.publisher);
  const d = parseDate(v.publishedDate, now);
  if (d) {
    src.published = { year: d.year };
    src.confidence.published = 'high';
  }
  src.isbn = isbn;
  return src;
}

/** Google-Books-Link: Band abfragen; mit ISBN werden die besseren Katalogdaten ergänzt. */
export async function resolveGoogleVolume(id: string, ctx: Ctx): Promise<SourceData | null> {
  const now = ctx.now();
  let g: SourceData | null = null;
  let isbn: string | undefined;
  try {
    const v = await fetchJson<J>(ctx, `${GOOGLE_BOOKS}/${encodeURIComponent(id)}`);
    const ids: { type?: string; identifier?: string }[] = v?.volumeInfo?.industryIdentifiers ?? [];
    isbn = ids.find((x) => x.type === 'ISBN_13')?.identifier ?? undefined;
    g = parseGoogleBooks({ items: [v] }, isbn ?? '', now);
    if (g && !isbn) g.isbn = undefined;
  } catch {
    return null;
  }
  if (!g) return null;
  if (isbn) {
    const full = await resolveIsbn(isbn, ctx).catch(() => null);
    if (full) return fillGaps(full, g);
  }
  if (!g.authors.length) addWarning(g, 'Kein Autor gefunden – bitte prüfen (ggf. Herausgeber:innen).');
  if (!g.publisher) addWarning(g, 'Kein Verlag gefunden – bitte ergänzen.');
  if (!g.published) addWarning(g, 'Kein Erscheinungsjahr gefunden – bitte ergänzen.');
  addWarning(g, 'Auflage und Erscheinungsort bitte im Buch kontrollieren (Katalogdaten sind nicht immer vollständig).');
  return g;
}

export async function resolveIsbn(isbn: string, ctx: Ctx): Promise<SourceData | null> {
  const now = ctx.now();
  let result: SourceData | null = null;
  try {
    const j = await fetchJson<J>(ctx, `${OPENLIBRARY_BOOKS}?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
    result = parseOpenLibrary(j, isbn, now);
  } catch {
    /* Fallback */
  }
  const complete = (s: SourceData | null) => !!s && !!s.title && s.authors.length > 0 && !!s.publisher && !!s.published;
  if (!complete(result)) {
    try {
      const j = await fetchJson<J>(ctx, `${GOOGLE_BOOKS}?q=isbn:${isbn}&maxResults=1`);
      const g = parseGoogleBooks(j, isbn, now);
      if (g) result = result ? fillGaps(result, g) : g;
    } catch {
      /* ignorieren */
    }
  }
  if (!result) return null;
  if (!result.authors.length) addWarning(result, 'Kein Autor gefunden – bitte prüfen (ggf. Herausgeber:innen).');
  if (!result.publisher) addWarning(result, 'Kein Verlag gefunden – bitte ergänzen.');
  if (!result.published) addWarning(result, 'Kein Erscheinungsjahr gefunden – bitte ergänzen.');
  addWarning(result, 'Auflage und Erscheinungsort bitte im Buch kontrollieren (Katalogdaten sind nicht immer vollständig).');
  return result;
}
