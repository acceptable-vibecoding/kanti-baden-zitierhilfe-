import type { SourceData } from '../../types';
import { fetchJson, fetchText } from '../http';
import { buildFromExtraction, parseHtmlToSource, type PageExtraction } from '../html';
import { parseDate } from '../dates';
import { siteNameFromDomain } from '../news';
import { HEDGE_DELAY_MS, MAX_HTML_CHARS, PAGE_PROXIES, PAGE_TOTAL_BUDGET_MS, REQUEST_TIMEOUT_MS, type PageProxy } from '../proxies';
import { addWarning, cleanText, emptySource, hostOf, type Ctx } from '../util';

type J = any;

export const FAILURE_WARNING =
  'Die Seite konnte nicht automatisch gelesen werden (Zugriff gesperrt, Bezahlschranke oder Dienst nicht erreichbar). Bitte Titel, Autor und Datum von Hand ergänzen.';

export function isPdfUrl(url: string): boolean {
  try {
    return /\.pdf$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

export function isImageUrl(url: string): boolean {
  try {
    return /\.(jpe?g|png|gif|webp|svg|tiff?|avif)$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

function filenameTitle(url: string): string | undefined {
  try {
    const last = new URL(url).pathname.split('/').filter(Boolean).pop();
    if (!last) return undefined;
    let name = decodeURIComponent(last).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_+]+/g, ' ');
    name = name.replace(/(?<=\p{L})-(?=\p{L})/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!name) return undefined;
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return undefined;
  }
}

/** Teilergebnis, wenn nichts abgerufen werden konnte. */
export function partialFromUrl(url: string, ctx: Ctx, extraWarning = FAILURE_WARNING): SourceData {
  const now = ctx.now();
  const host = hostOf(url);
  const src = buildFromExtraction({ authors: [], ldTypes: [] }, url, now);
  src.warnings = [extraWarning];
  src.siteName = siteNameFromDomain(host);
  src.containerTitle = src.siteName;
  src.confidence = { siteName: 'low' };
  delete src.title;
  return src;
}

export function resolveDocumentUrl(url: string, ctx: Ctx, kind: 'pdf' | 'bild'): SourceData {
  const now = ctx.now();
  const host = hostOf(url);
  const src = emptySource(kind === 'pdf' ? 'andere' : 'bild', now);
  src.url = url;
  src.siteName = siteNameFromDomain(host);
  src.confidence.siteName = 'low';
  const t = filenameTitle(url);
  if (t) {
    src.title = t;
    src.confidence.title = 'low';
  }
  addWarning(
    src,
    kind === 'pdf'
      ? 'PDF-Dokument: Der Titel stammt nur aus dem Dateinamen. Bitte Titel, Autor/Herausgeber und Datum im Dokument nachsehen.'
      : 'Bild: Bitte Urheber:in, Titel und Datum auf der Seite nachsehen und ergänzen.',
  );
  return src;
}

/** Microlink-JSON -> SourceData. */
export function parseMicrolink(json: J, url: string, now: Date): SourceData | null {
  const d = json?.data;
  if (!d || json?.status === 'fail' || json?.status === 'error') return null;
  if (!d.title && !d.author && !d.publisher) return null;
  const ex: PageExtraction = {
    authors: d.author ? [String(d.author)] : [],
    authorSource: 'meta',
    title: d.title ? cleanText(d.title) : undefined,
    titleSource: 'og',
    siteName: d.publisher ? cleanText(d.publisher) : undefined,
    published: typeof d.date === 'string' ? d.date : undefined,
    publishedSource: 'meta',
    ldTypes: [],
    lang: d.lang,
  };
  if (ex.published && !parseDate(ex.published, now)) delete ex.published;
  return buildFromExtraction(ex, url, now);
}

async function viaProxy(p: PageProxy, fetchUrl: string, url: string, ctx: Ctx, timeoutMs: number): Promise<{ source: SourceData; blocked: boolean } | null> {
  const proxyUrl = p.build(fetchUrl);
  if (p.kind === 'microlink') {
    const j = await fetchJson<J>(ctx, proxyUrl, { timeoutMs });
    const s = parseMicrolink(j, url, ctx.now());
    return s ? { source: s, blocked: false } : null;
  }
  const html = await fetchText(ctx, proxyUrl, { timeoutMs, maxChars: MAX_HTML_CHARS });
  if (html.length < 200) return null;
  const t = html.trimStart();
  if (t.startsWith('{') && /"(error|status)"/.test(t.slice(0, 300)) && !/<html/i.test(t.slice(0, 2000))) return null;
  return parseHtmlToSource(html, url, ctx.now());
}

/**
 * Fragt die Proxy-Kette ab. Startet den nächsten Dienst, sobald der aktuelle scheitert oder nach
 * HEDGE_DELAY_MS noch nicht fertig ist; der erste brauchbare Treffer gewinnt.
 */
function raceProxies(url: string, fetchUrl: string, ctx: Ctx): Promise<SourceData | null> {
  const list = PAGE_PROXIES;
  return new Promise((resolve) => {
    let idx = 0;
    let pending = 0;
    let done = false;
    const finish = (v: SourceData | null) => {
      if (done) return;
      done = true;
      clearTimeout(budget);
      resolve(v);
    };
    const budget = setTimeout(() => finish(null), PAGE_TOTAL_BUDGET_MS);
    ctx.signal?.addEventListener('abort', () => finish(null), { once: true });
    const startNext = () => {
      if (done) return;
      if (idx >= list.length) {
        if (pending === 0) finish(null);
        return;
      }
      const p = list[idx++];
      pending++;
      let advanced = false;
      const advance = () => {
        if (advanced) return;
        advanced = true;
        clearTimeout(hedge);
        startNext();
      };
      const hedge = setTimeout(advance, HEDGE_DELAY_MS);
      viaProxy(p, fetchUrl, url, ctx, Math.min(REQUEST_TIMEOUT_MS, ctx.timeoutMs))
        .then((r) => {
          if (r && !r.blocked) finish(r.source);
        })
        .catch(() => undefined)
        .finally(() => {
          pending--;
          advance();
        });
    };
    startNext();
  });
}

/** Holt die Seite über die Proxy-Kette und liest die Metadaten. Wirft nie. */
export async function resolveWebpage(url: string, fetchUrl: string, ctx: Ctx): Promise<SourceData> {
  if (isPdfUrl(fetchUrl)) return resolveDocumentUrl(url, ctx, 'pdf');
  if (isImageUrl(fetchUrl)) return resolveDocumentUrl(url, ctx, 'bild');
  try {
    const r = await raceProxies(url, fetchUrl, ctx);
    if (r) return r;
  } catch {
    /* Teilergebnis unten */
  }
  return partialFromUrl(url, ctx);
}
