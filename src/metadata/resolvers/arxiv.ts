import type { SourceData } from '../../types';
import { fetchText } from '../http';
import { parseAuthors } from '../names';
import { ARXIV_API } from '../proxies';
import { addWarning, cleanText, emptySource, type Ctx } from '../util';
import { resolveDoi } from './doi';

/** Parst die Atom-Antwort der arXiv-API (Fallback). */
export function parseArxivAtom(xml: string, id: string, now: Date): SourceData | null {
  const doc = new DOMParser().parseFromString(xml.replace(/^\s*<\?xml[^>]*\?>/, ''), 'text/xml');
  const entry = doc.querySelector('entry');
  if (!entry) return null;
  const title = cleanText(entry.querySelector('title')?.textContent);
  if (!title || /^error/i.test(title)) return null;
  const src = emptySource('zeitschriftenartikel', now);
  src.title = title;
  src.confidence.title = 'high';
  src.authors = parseAuthors(Array.from(entry.querySelectorAll('author > name')).map((n) => n.textContent ?? ''));
  src.confidence.authors = 'high';
  const pub = cleanText(entry.querySelector('published')?.textContent).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (pub) {
    src.published = { year: +pub[1], month: +pub[2], day: +pub[3] };
    src.confidence.published = 'high';
  }
  src.doi = `10.48550/arXiv.${id}`;
  return src;
}

export async function resolveArxiv(id: string, ctx: Ctx): Promise<SourceData | null> {
  const now = ctx.now();
  const absUrl = `https://arxiv.org/abs/${id}`;
  let src: SourceData | null = await resolveDoi(`10.48550/arXiv.${id}`, ctx, absUrl);
  if (!src) {
    try {
      const xml = await fetchText(ctx, `${ARXIV_API}?id_list=${encodeURIComponent(id)}`);
      src = parseArxivAtom(xml, id, now);
      if (src) src.url = absUrl;
    } catch {
      /* nichts gefunden */
    }
  }
  if (!src) return null;
  src.type = 'zeitschriftenartikel';
  src.containerTitle = 'arXiv';
  src.confidence.containerTitle = 'high';
  src.publisher = src.publisher ?? 'arXiv';
  src.warnings = src.warnings.filter((w) => !/Zeitschrift|Quellentyp/.test(w));
  addWarning(src, 'Dies ist ein Preprint von arXiv (nicht begutachtet). Falls eine veröffentlichte Version existiert, diese zitieren.');
  return src;
}
