import type { SourceData } from '../../types';
import { parseDate } from '../dates';
import { fetchJson } from '../http';
import { wikipediaSummary } from '../proxies';
import { addWarning, cleanText, emptySource, type Ctx } from '../util';

type J = any;

/** Erkennt Wikipedia-URLs: de.wikipedia.org/wiki/Titel, m.-Varianten, /w/index.php?title=. */
export function parseWikipediaUrl(url: string): { lang: string; title: string } | null {
  try {
    const u = new URL(url);
    const m = u.hostname.match(/^([a-z-]{2,12})(?:\.m)?\.wikipedia\.org$/i);
    if (!m) return null;
    let title = '';
    if (u.pathname.startsWith('/wiki/')) title = decodeURIComponent(u.pathname.slice(6));
    else if (u.pathname.startsWith('/w/index.php')) title = u.searchParams.get('title') ?? '';
    title = title.replace(/_/g, ' ').trim();
    if (!title) return null;
    return { lang: m[1].toLowerCase(), title };
  } catch {
    return null;
  }
}

export function parseWikipediaSummary(json: J, lang: string, url: string, now: Date): SourceData {
  const src = emptySource('wikipedia', now);
  const title = cleanText(json?.titles?.normalized ?? json?.title);
  if (title) {
    src.title = title;
    src.confidence.title = 'high';
  }
  src.siteName = 'Wikipedia';
  src.containerTitle = 'Wikipedia';
  src.publisher = 'Wikimedia Foundation';
  src.confidence.siteName = 'high';
  const upd = parseDate(json?.timestamp, now);
  if (upd) {
    src.updated = upd;
    src.confidence.updated = 'high';
  }
  // Wikipedia-Artikel haben keine einzelnen Autoren; Veröffentlichungsdatum gibt es nicht.
  src.url = url.replace(/^(https?:\/\/[a-z-]+)\.m\.wikipedia\.org/i, '$1.wikipedia.org');
  if (json?.lang || lang) src.platform = undefined;
  return src;
}

export async function resolveWikipedia(url: string, ctx: Ctx): Promise<SourceData> {
  const now = ctx.now();
  const parsed = parseWikipediaUrl(url);
  if (!parsed) {
    const s = emptySource('wikipedia', now);
    s.url = url;
    s.siteName = 'Wikipedia';
    addWarning(s, 'Der Wikipedia-Artikel konnte nicht erkannt werden – bitte Titel und Datum ergänzen.');
    return s;
  }
  try {
    const j = await fetchJson<J>(ctx, wikipediaSummary(parsed.lang, parsed.title.replace(/ /g, '_')));
    const s = parseWikipediaSummary(j, parsed.lang, url, now);
    if (!s.updated) addWarning(s, 'Das Datum der letzten Bearbeitung konnte nicht ermittelt werden – bitte unten auf der Seite („Diese Seite wurde zuletzt am … bearbeitet“) nachsehen.');
    return s;
  } catch {
    const s = emptySource('wikipedia', now);
    s.url = url.replace(/^(https?:\/\/[a-z-]+)\.m\.wikipedia\.org/i, '$1.wikipedia.org');
    s.title = parsed.title;
    s.confidence.title = 'low';
    s.siteName = 'Wikipedia';
    s.containerTitle = 'Wikipedia';
    s.publisher = 'Wikimedia Foundation';
    addWarning(s, 'Wikipedia konnte nicht abgefragt werden. Titel stammt aus dem Link; bitte das Datum der letzten Bearbeitung ergänzen.');
    return s;
  }
}
