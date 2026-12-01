import type { SourceData } from '../types';
import { detectInput, type Detected } from './detect';
import { parseHtmlToSource } from './html';
import { MAX_HTML_CHARS, VIDEO_DATE_BUDGET_MS } from './proxies';
import { resolveArxiv } from './resolvers/arxiv';
import { resolveGoogleVolume, resolveIsbn } from './resolvers/books';
import { resolveDoi } from './resolvers/doi';
import { resolveOEmbed, videoPlatform, canonicalVideoUrl } from './resolvers/video';
import { parseWikipediaUrl, resolveWikipedia } from './resolvers/wikipedia';
import { partialFromUrl, resolveWebpage } from './resolvers/webpage';
import { addWarning, emptySource, fillGaps, makeCtx, withBudget, type Ctx, type ResolveOptions } from './util';

export * from '../types';
export { detectInput, normalizeUrl } from './detect';
export { buildBookmarklet, isKbzPageMessage } from './bookmarklet';
export type { KbzPageMessage } from './bookmarklet';
export type { DetectResult, Detected } from './detect';
export { parseAuthors, parsePerson } from './names';
export { parseDate } from './dates';
export type { ResolveOptions } from './util';

export const ERR_ABORTED = 'Abgebrochen.';

export type ResolveResult = { ok: true; source: SourceData } | { ok: false; error: string };

async function resolveVideo(url: string, fetchUrl: string, platform: 'youtube' | 'vimeo', ctx: Ctx): Promise<SourceData> {
  const canon = canonicalVideoUrl(fetchUrl, platform);
  // oEmbed (Titel/Kanal) und Seite (Datum/Dauer) parallel; Seite ist nur Zusatz.
  // Das Datum ist nur Zusatz: nach VIDEO_DATE_BUDGET_MS wird ohne Seite weitergemacht (oEmbed bleibt).
  const [oe, page] = await Promise.all([
    resolveOEmbed(url, platform, ctx),
    withBudget<SourceData | null>(
      VIDEO_DATE_BUDGET_MS,
      null,
      (signal) => resolveWebpage(canon, canon, { ...ctx, signal }),
      ctx.signal,
    ).catch(() => null),
  ]);
  const pageOk = page && (page.published || page.duration) ? page : null;
  if (oe) {
    if (pageOk) {
      oe.published ??= pageOk.published;
      oe.duration ??= pageOk.duration;
      if (oe.published) oe.confidence.published = 'high';
    }
    if (!oe.published) addWarning(oe, 'Das Veröffentlichungsdatum des Videos konnte nicht ermittelt werden – bitte beim Video nachsehen.');
    return oe;
  }
  if (page && (page.title || page.authors.length)) {
    page.type = 'video';
    page.platform = platform === 'youtube' ? 'YouTube' : 'Vimeo';
    return page;
  }
  const p = partialFromUrl(canon, ctx);
  p.type = 'video';
  p.platform = platform === 'youtube' ? 'YouTube' : 'Vimeo';
  return p;
}

async function resolveDetected(d: Detected, ctx: Ctx): Promise<SourceData> {
  const now = ctx.now();
  switch (d.kind) {
    case 'doi': {
      const r = await resolveDoi(d.doi, ctx);
      if (r) return r;
      const s = emptySource('andere', now);
      s.doi = d.doi;
      s.url = `https://doi.org/${d.doi}`;
      addWarning(s, 'Zu dieser DOI wurden keine Daten gefunden (oder der Dienst ist nicht erreichbar). Bitte die Angaben von Hand ergänzen.');
      return s;
    }
    case 'isbn': {
      const r = await resolveIsbn(d.isbn, ctx);
      if (r) return r;
      const s = emptySource('buch', now);
      s.isbn = d.isbn;
      addWarning(s, 'Zu dieser ISBN wurden keine Daten gefunden (oder der Dienst ist nicht erreichbar). Bitte die Angaben von Hand ergänzen.');
      return s;
    }
    case 'googlebooks': {
      const r = await resolveGoogleVolume(d.id, ctx);
      if (r) return r;
      const page = await resolveWebpage(d.url, d.url, ctx);
      page.type = 'buch';
      return page;
    }
    case 'arxiv': {
      const r = await resolveArxiv(d.id, ctx);
      if (r) return r;
      const s = emptySource('zeitschriftenartikel', now);
      s.url = `https://arxiv.org/abs/${d.id}`;
      s.containerTitle = 'arXiv';
      addWarning(s, 'Zu dieser arXiv-Nummer wurden keine Daten gefunden. Bitte die Angaben von Hand ergänzen.');
      return s;
    }
    case 'url': {
      if (parseWikipediaUrl(d.url)) return resolveWikipedia(d.url, ctx);
      const vp = videoPlatform(d.host);
      if (vp) return resolveVideo(d.url, d.fetchUrl, vp, ctx);
      const page = await resolveWebpage(d.url, d.fetchUrl, ctx);
      // Wissenschaftliche Seite mit DOI: Crossref ist zuverlässiger als Meta-Tags.
      if (page.doi && page.type === 'zeitschriftenartikel') {
        const cr = await resolveDoi(page.doi, ctx, d.url).catch(() => null);
        if (cr) {
          const merged = fillGaps(cr, page);
          merged.url = d.url;
          return merged;
        }
      }
      return page;
    }
  }
}

/**
 * Hauptfunktion: Eingabe (Link, DOI, ISBN, arXiv) -> SourceData.
 * Wirft nie; ungültige Eingaben liefern { ok: false, error } mit deutscher Meldung,
 * nicht abrufbare Quellen ein Teilergebnis mit Warnung.
 */
export async function resolveSource(input: string, options: ResolveOptions = {}): Promise<ResolveResult> {
  const det = detectInput(input);
  if (!det.ok) return { ok: false, error: det.error };
  if (options.signal?.aborted) return { ok: false, error: ERR_ABORTED };
  const ctx = makeCtx(options);
  try {
    const source = await resolveDetected(det, ctx);
    if (det.notice) addWarning(source, det.notice);
    if (options.signal?.aborted) return { ok: false, error: ERR_ABORTED };
    return { ok: true, source };
  } catch {
    if (options.signal?.aborted) return { ok: false, error: ERR_ABORTED };
    const s = det.kind === 'url' ? partialFromUrl(det.url, ctx) : emptySource('andere', ctx.now());
    if (det.kind !== 'url') addWarning(s, 'Beim Abrufen der Daten ist ein Fehler aufgetreten. Bitte die Angaben von Hand ergänzen.');
    return { ok: true, source: s };
  }
}

/**
 * Wie resolveSource, aber ohne Netzwerk: wertet bereits vorhandenes HTML aus (z. B. vom Bookmarklet).
 * `url` ist die Adresse der Seite; sie wird wie eine Eingabe bereinigt.
 */
export function resolveFromHtml(html: string, url: string, options: ResolveOptions = {}): ResolveResult {
  const det = detectInput(url);
  if (!det.ok) return { ok: false, error: det.error };
  if (det.kind !== 'url') return { ok: false, error: 'Für diese Funktion wird die Adresse einer Webseite benötigt.' };
  const ctx = makeCtx(options);
  try {
    const { source, blocked } = parseHtmlToSource(html.slice(0, MAX_HTML_CHARS), det.url, ctx.now());
    if (blocked) return { ok: true, source: partialFromUrl(det.url, ctx) };
    if (parseWikipediaUrl(det.url)) source.type = 'wikipedia';
    return { ok: true, source };
  } catch {
    return { ok: true, source: partialFromUrl(det.url, ctx) };
  }
}
