import type { DateParts, Person, SourceData, SourceType } from '../../types';
import { CROSSREF_WORKS, DATACITE_DOIS, DOI_ORG } from '../proxies';
import { fetchJson } from '../http';
import { parseAuthors, parsePerson } from '../names';
import { addWarning, cleanText, emptySource, normalizePages, type Ctx } from '../util';

type J = any;

const firstStr = (v: J): string | undefined => {
  const x = Array.isArray(v) ? v[0] : v;
  const s = cleanText(x);
  return s || undefined;
};

function csDate(v: J, now: Date): DateParts | undefined {
  const dp = v?.['date-parts']?.[0];
  if (!Array.isArray(dp) || !dp[0]) return undefined;
  const [year, month, day] = dp.map((n: unknown) => (typeof n === 'number' ? n : parseInt(String(n), 10)));
  if (!year || year > now.getFullYear()) return undefined;
  const d: DateParts = { year };
  if (month >= 1 && month <= 12) d.month = month;
  if (d.month && day >= 1 && day <= 31) d.day = day;
  return d;
}

function mapType(t: string | undefined): SourceType {
  switch ((t ?? '').toLowerCase()) {
    case 'journal-article':
    case 'article-journal':
    case 'posted-content':
    case 'preprint':
    case 'magazine-article':
    case 'article-magazine':
    case 'journal-issue':
      return 'zeitschriftenartikel';
    case 'book':
    case 'monograph':
    case 'edited-book':
    case 'reference-book':
    case 'textbook':
      return 'buch';
    case 'book-chapter':
    case 'chapter':
    case 'book-section':
    case 'proceedings-article':
    case 'paper-conference':
    case 'reference-entry':
      return 'sammelband-beitrag';
    case 'article-newspaper':
      return 'online-zeitung';
    case 'dataset':
    case 'report':
    case 'dissertation':
    case 'thesis':
    default:
      return 'andere';
  }
}

function persons(list: J, ctx?: { siteName?: string }): Person[] {
  if (!Array.isArray(list)) return [];
  const out: Person[] = [];
  for (const a of list) {
    if (a?.family) {
      out.push({ family: cleanText(a.family), ...(a.given ? { given: cleanText(a.given) } : {}) });
    } else if (a?.name) {
      const p = parsePerson(String(a.name), ctx);
      out.push(p ?? { family: cleanText(a.name), isOrganization: true });
      if (p && a.name && !/,|\s/.test(a.name)) p.isOrganization = true;
    } else if (a?.literal) {
      out.push({ family: cleanText(a.literal), isOrganization: true });
    }
  }
  return out;
}

/** Parst Crossref-Works-Nachrichten und CSL-JSON (doi.org Content Negotiation). */
export function parseCsl(msg: J, now: Date, inputUrl?: string): SourceData {
  const type = mapType(msg.type);
  const src = emptySource(type, now);
  const title = firstStr(msg.title);
  if (title) {
    src.title = title;
    src.confidence.title = 'high';
  }
  const sub = firstStr(msg.subtitle);
  if (sub && title && !title.toLowerCase().includes(sub.toLowerCase())) src.subtitle = sub;
  src.authors = persons(msg.author);
  if (src.authors.length) src.confidence.authors = 'high';
  const eds = persons(msg.editor);
  if (eds.length) src.editors = eds;
  const container = firstStr(msg['container-title']);
  if (container) {
    src.containerTitle = container;
    src.confidence.containerTitle = 'high';
  }
  if (msg.publisher) src.publisher = cleanText(msg.publisher);
  const place = firstStr(msg['publisher-location']);
  if (place) src.place = place;
  const ed = msg['edition-number'] ?? msg.edition;
  if (ed) src.edition = cleanText(ed);
  const pub =
    csDate(msg.issued, now) ?? csDate(msg['published-print'], now) ?? csDate(msg['published-online'], now) ??
    csDate(msg.published, now) ?? csDate(msg.created, now);
  if (pub) {
    src.published = pub;
    src.confidence.published = pub.day ? 'high' : 'low';
  }
  if (msg.volume) src.volume = cleanText(msg.volume);
  if (msg.issue) src.issue = cleanText(msg.issue);
  const pages = normalizePages(msg.page ?? msg['article-number']);
  if (pages) src.pages = pages;
  const doi = msg.DOI ?? msg.doi;
  if (doi) src.doi = String(doi);
  const isbn = firstStr(msg.ISBN)?.replace(/[^0-9Xx]/g, '');
  if (isbn && (isbn.length === 10 || isbn.length === 13)) src.isbn = isbn;
  src.url = inputUrl ?? (doi ? `https://doi.org/${doi}` : msg.URL);
  return src;
}

/** DataCite (u. a. arXiv): JSON:API-Format. */
export function parseDataCite(json: J, now: Date, url?: string): SourceData {
  const a = json?.data?.attributes ?? {};
  const src = emptySource('zeitschriftenartikel', now);
  const t = a.titles?.[0]?.title;
  if (t) {
    src.title = cleanText(t);
    src.confidence.title = 'high';
  }
  const authors: Person[] = [];
  for (const c of a.creators ?? []) {
    if (c.familyName) authors.push({ family: cleanText(c.familyName), ...(c.givenName ? { given: cleanText(c.givenName) } : {}) });
    else if (c.nameType === 'Organizational') authors.push({ family: cleanText(c.name), isOrganization: true });
    else if (c.name) authors.push(...parseAuthors([c.name]));
  }
  src.authors = authors;
  if (authors.length) src.confidence.authors = 'high';
  if (a.publisher) src.publisher = cleanText(typeof a.publisher === 'string' ? a.publisher : a.publisher.name);
  const y = parseInt(a.publicationYear, 10);
  if (y && y <= now.getFullYear()) {
    src.published = { year: y };
    src.confidence.published = 'low';
  }
  const issued = (a.dates ?? []).find((d: J) => /issued|available|submitted|created/i.test(d.dateType ?? ''))?.date;
  const m = typeof issued === 'string' ? issued.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
  if (m && parseInt(m[1], 10) === y) {
    src.published = { year: y, month: +m[2], day: +m[3] };
    src.confidence.published = 'high';
  }
  if (a.doi) src.doi = String(a.doi);
  src.url = url ?? (a.doi ? `https://doi.org/${a.doi}` : undefined);
  return src;
}

export async function resolveDoi(doi: string, ctx: Ctx, inputUrl?: string): Promise<SourceData | null> {
  const now = ctx.now();
  // arXiv-DOIs (10.48550) gibt es nicht bei Crossref, sondern bei DataCite.
  if (/^10\.48550\//i.test(doi)) {
    try {
      const j = await fetchJson<J>(ctx, `${DATACITE_DOIS}${encodeURIComponent(doi.toLowerCase()).replace(/%2F/gi, '/')}`);
      if (j?.data?.attributes) return finalize(parseDataCite(j, now, inputUrl), doi);
    } catch {
      /* weiter mit doi.org */
    }
  }
  try {
    const j = await fetchJson<J>(ctx, `${CROSSREF_WORKS}${encodeURIComponent(doi).replace(/%2F/gi, '/')}`);
    if (j?.message) return finalize(parseCsl(j.message, now, inputUrl), doi);
  } catch {
    /* Fallback */
  }
  try {
    const j = await fetchJson<J>(ctx, `${DOI_ORG}${doi}`, { headers: { Accept: 'application/vnd.citationstyles.csl+json' } });
    if (j && (j.title || j.author)) return finalize(parseCsl({ ...j, DOI: j.DOI ?? doi }, now, inputUrl), doi);
  } catch {
    /* Fallback */
  }
  try {
    const j = await fetchJson<J>(ctx, `${DATACITE_DOIS}${encodeURIComponent(doi.toLowerCase()).replace(/%2F/gi, '/')}`);
    if (j?.data?.attributes) return finalize(parseDataCite(j, now, inputUrl), doi);
  } catch {
    /* nichts gefunden */
  }
  return null;
}

function finalize(src: SourceData, doi: string): SourceData {
  src.doi = src.doi ?? doi;
  if (!src.title) addWarning(src, 'Kein Titel gefunden – bitte ergänzen.');
  if (!src.authors.length) addWarning(src, 'Kein Autor gefunden – bitte prüfen.');
  if (!src.published) addWarning(src, 'Kein Erscheinungsjahr gefunden – bitte prüfen.');
  if (src.type === 'zeitschriftenartikel' && !src.containerTitle) addWarning(src, 'Name der Zeitschrift fehlt – bitte ergänzen.');
  if (src.type === 'andere') addWarning(src, 'Der Quellentyp konnte nicht sicher bestimmt werden – bitte prüfen.');
  return src;
}
