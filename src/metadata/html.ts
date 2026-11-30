import type { Person, SourceData, SourceType } from '../types';
import { parseDate, parseIsoDuration } from './dates';
import { parseAuthors, type NameCtx } from './names';
import { isNewsDomain, newsSiteFor, siteNameFromDomain } from './news';
import { addWarning, cleanText, emptySource, hostOf, normalizePages } from './util';

type J = any;

/** Rohe, noch nicht interpretierte Werte aus einer HTML-Seite. */
export interface PageExtraction {
  title?: string;
  titleSource?: 'citation' | 'jsonld' | 'og' | 'dc' | 'twitter' | 'h1' | 'title';
  authors: string[];
  authorSource?: 'citation' | 'jsonld' | 'dc' | 'meta' | 'dom';
  published?: string;
  publishedSource?: 'meta' | 'jsonld' | 'time';
  modified?: string;
  siteName?: string;
  journal?: string;
  publisher?: string;
  doi?: string;
  volume?: string;
  issue?: string;
  firstPage?: string;
  lastPage?: string;
  isbn?: string;
  duration?: string;
  ldTypes: string[];
  ogType?: string;
  canonical?: string;
  lang?: string;
}

const SEP = /\s+(?:\||–|—|-|·|::|•|«|»|:)\s+/;

function metaMap(doc: Document): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const push = (k: string | null, v: string | null) => {
    if (!k || v == null) return;
    const key = k.trim().toLowerCase();
    const val = cleanText(v);
    if (!val) return;
    const arr = map.get(key);
    if (arr) arr.push(val);
    else map.set(key, [val]);
  };
  doc.querySelectorAll('meta').forEach((el) => {
    const content = el.getAttribute('content');
    push(el.getAttribute('name'), content);
    push(el.getAttribute('property'), content);
    push(el.getAttribute('itemprop'), content);
  });
  return map;
}

function ldNames(v: J, idMap: Map<string, J>, depth = 0): string[] {
  if (v == null || depth > 4) return [];
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap((x) => ldNames(x, idMap, depth + 1));
  if (typeof v === 'object') {
    if (v['@id'] && Object.keys(v).length === 1 && idMap.has(v['@id'])) return ldNames(idMap.get(v['@id']), idMap, depth + 1);
    if (v.name) return ldNames(v.name, idMap, depth + 1);
    if (v.givenName || v.familyName) return [`${v.givenName ?? ''} ${v.familyName ?? ''}`.trim()];
  }
  return [];
}

const LD_ARTICLE_PRIORITY = [
  'newsarticle', 'reportagenewsarticle', 'analysisnewsarticle', 'backgroundnewsarticle', 'opinionnewsarticle',
  'scholarlyarticle', 'medicalscholarlyarticle', 'techarticle', 'article', 'blogposting', 'socialmediaposting',
  'report', 'book', 'videoobject', 'podcastepisode', 'audioobject', 'imageobject', 'liveblogposting',
  'creativework', 'webpage', 'itempage', 'profilepage', 'aboutpage',
];

function typesOf(n: J): string[] {
  const t = n?.['@type'];
  const arr = Array.isArray(t) ? t : t ? [t] : [];
  return arr.map((x: unknown) => String(x).replace(/^.*[/#]/, '').toLowerCase());
}

function parseLdJson(raw: string): J | undefined {
  const t = raw.trim().replace(/^<!--|-->$/g, '').replace(/^\s*\/\/<!\[CDATA\[|\/\/\]\]>\s*$/g, '');
  try {
    return JSON.parse(t);
  } catch {
    try {
      return JSON.parse(t.replace(/[\u0000-\u001f]+/g, ' '));
    } catch {
      return undefined;
    }
  }
}

function collectLd(doc: Document): { nodes: J[]; idMap: Map<string, J> } {
  const nodes: J[] = [];
  const idMap = new Map<string, J>();
  const seen = new Set<unknown>();
  const visit = (v: J, depth: number) => {
    if (depth > 6 || v == null) return;
    if (Array.isArray(v)) return v.forEach((x) => visit(x, depth + 1));
    if (typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    if (v['@id'] && typeof v['@id'] === 'string' && Object.keys(v).length > 1) idMap.set(v['@id'], v);
    if (v['@type']) nodes.push(v);
    for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'hasPart', 'about', 'isPartOf', 'publisher']) {
      if (v[k] && typeof v[k] === 'object') visit(v[k], depth + 1);
    }
  };
  doc.querySelectorAll('script[type="application/ld+json" i], script[type="application/ld+json"]').forEach((s) => {
    const parsed = parseLdJson(s.textContent ?? '');
    if (parsed) visit(parsed, 0);
  });
  return { nodes, idMap };
}

function firstNonEmpty(...vals: (string | undefined)[]): string | undefined {
  for (const v of vals) if (v && v.trim()) return v.trim();
  return undefined;
}

function isUrlLike(s: string): boolean {
  return /^https?:\/\//i.test(s) || /^www\./i.test(s);
}

/** Liest Metadaten aus dem HTML-Dokument. */
export function extractFromDocument(doc: Document, pageUrl: string): PageExtraction {
  const meta = metaMap(doc);
  const get = (...keys: string[]): string | undefined => {
    for (const k of keys) {
      const v = meta.get(k.toLowerCase());
      if (v?.length) return v[0];
    }
    return undefined;
  };
  const all = (...keys: string[]): string[] => keys.flatMap((k) => meta.get(k.toLowerCase()) ?? []);

  const { nodes, idMap } = collectLd(doc);
  let primary: J | undefined;
  for (const ty of LD_ARTICLE_PRIORITY) {
    primary = nodes.find((n) => typesOf(n).includes(ty));
    if (primary) break;
  }
  const ldTypes = [...new Set(nodes.flatMap(typesOf))];
  const website = nodes.find((n) => typesOf(n).includes('website'));
  const ldPublisher = firstNonEmpty(...ldNames(primary?.publisher, idMap));
  const ldIsPartOf = ((): string | undefined => {
    const p = primary?.isPartOf;
    const cands = Array.isArray(p) ? p : p ? [p] : [];
    for (const c of cands) {
      const o = typeof c === 'object' && c['@id'] && idMap.has(c['@id']) ? idMap.get(c['@id']) : c;
      const ty = typesOf(o);
      if (ty.includes('periodical') || ty.includes('publicationissue') || ty.includes('publicationvolume')) return ldNames(o?.name, idMap)[0];
    }
    return undefined;
  })();

  const ex: PageExtraction = { authors: [], ldTypes, ogType: get('og:type') };

  // --- Titel ---
  const h1 = doc.querySelector('h1');
  const candidates: [string | undefined, PageExtraction['titleSource']][] = [
    [get('citation_title'), 'citation'],
    [firstNonEmpty(...ldNames(primary?.headline ?? primary?.name, idMap)), 'jsonld'],
    [get('og:title'), 'og'],
    [get('dc.title', 'dcterms.title'), 'dc'],
    [get('twitter:title'), 'twitter'],
    [h1 ? cleanText(h1.textContent) : undefined, 'h1'],
    [cleanText(doc.querySelector('title')?.textContent), 'title'],
  ];
  for (const [t, src] of candidates) {
    if (t && t.trim()) {
      ex.title = cleanText(t);
      ex.titleSource = src;
      break;
    }
  }

  // --- Autoren ---
  const citAuthors = all('citation_author', 'dc.creator', 'dcterms.creator');
  const ldAuthors = ldNames(primary?.author ?? primary?.creator, idMap);
  const metaAuthors = all('author', 'article:author', 'parsely-author', 'sailthru.author', 'byl', 'twitter:data1').filter(
    (a) => !isUrlLike(a),
  );
  if (all('citation_author').length) {
    ex.authors = all('citation_author');
    ex.authorSource = 'citation';
  } else if (ldAuthors.length) {
    ex.authors = ldAuthors;
    ex.authorSource = 'jsonld';
  } else if (citAuthors.length) {
    ex.authors = citAuthors;
    ex.authorSource = 'dc';
  } else if (metaAuthors.length) {
    ex.authors = metaAuthors.slice(0, 1);
    ex.authorSource = 'meta';
  } else {
    const els = Array.from(doc.querySelectorAll('[rel="author"], [itemprop="author"], .byline, [class*="byline" i], [class*="author-name" i], .author'));
    for (const el of els.slice(0, 4)) {
      const inner = el.querySelector('[itemprop="name"]');
      const txt = cleanText((inner ?? el).textContent);
      if (txt && txt.length <= 80 && !isUrlLike(txt)) {
        ex.authors = [txt];
        ex.authorSource = 'dom';
        break;
      }
    }
  }

  // --- Daten ---
  const pubMeta = get(
    'citation_publication_date', 'citation_date', 'citation_online_date', 'article:published_time', 'og:article:published_time',
    'datepublished', 'dc.date.issued', 'dcterms.issued', 'dc.date.created', 'dcterms.created', 'dc.date', 'dcterms.date',
    'prism.publicationdate', 'parsely-pub-date', 'sailthru.date', 'publishdate', 'publish-date', 'pubdate', 'date', 'article.published',
    'cxenseparse:recs:publishtime', 'og:published_time', 'article:published',
  );
  const pubLd = typeof primary?.datePublished === 'string' ? primary.datePublished : undefined;
  if (pubMeta && parseDate(pubMeta, new Date())) {
    ex.published = pubMeta;
    ex.publishedSource = 'meta';
  } else if (pubLd) {
    ex.published = pubLd;
    ex.publishedSource = 'jsonld';
  } else {
    const t = doc.querySelector('time[itemprop="datePublished"][datetime], time[pubdate][datetime], article time[datetime], time[datetime]');
    const dt = t?.getAttribute('datetime');
    if (dt) {
      ex.published = dt;
      ex.publishedSource = 'time';
    } else if (pubMeta) {
      ex.published = pubMeta;
      ex.publishedSource = 'meta';
    }
  }
  ex.modified = firstNonEmpty(
    get('article:modified_time', 'og:updated_time', 'og:article:modified_time', 'datemodified', 'dc.date.modified', 'dcterms.modified', 'last-modified', 'revised'),
    typeof primary?.dateModified === 'string' ? primary.dateModified : undefined,
  );

  // --- Website / Zeitschrift / Verlag ---
  ex.siteName = firstNonEmpty(
    get('og:site_name', 'application-name', 'apple-mobile-web-app-title', 'twitter:site:name'),
    firstNonEmpty(...ldNames(website?.name, idMap)),
    ldPublisher,
  );
  ex.journal = firstNonEmpty(get('citation_journal_title', 'prism.publicationname', 'dc.source', 'citation_conference_title'), ldIsPartOf);
  ex.publisher = firstNonEmpty(get('citation_publisher', 'dc.publisher', 'dcterms.publisher'), ldPublisher);
  const doiRaw = firstNonEmpty(get('citation_doi', 'prism.doi', 'dc.identifier.doi'), all('dc.identifier', 'dcterms.identifier').find((x) => /^(doi:)?\s*10\.\d{4,}\//i.test(x)));
  ex.doi = doiRaw?.replace(/^doi:\s*/i, '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
  ex.volume = get('citation_volume', 'prism.volume');
  ex.issue = get('citation_issue', 'prism.number');
  ex.firstPage = get('citation_firstpage', 'prism.startingpage');
  ex.lastPage = get('citation_lastpage', 'prism.endingpage');
  ex.isbn = firstNonEmpty(get('citation_isbn', 'books:isbn', 'og:isbn'), typeof primary?.isbn === 'string' ? primary.isbn : undefined);
  ex.duration = firstNonEmpty(get('duration', 'video:duration'), typeof primary?.duration === 'string' ? primary.duration : undefined);
  ex.canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? get('og:url') ?? undefined;
  ex.lang = doc.documentElement?.getAttribute('lang') ?? get('og:locale') ?? undefined;
  void pageUrl;
  return ex;
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');

/** Entfernt "| NZZ", " - SRF News" usw. am Anfang oder Ende des Titels. */
export function stripSiteSuffix(title: string, siteCandidates: string[], aggressive: boolean): string {
  const cands = siteCandidates.filter(Boolean).map(norm).filter((c) => c.length >= 2);
  const parts = title.split(SEP);
  if (parts.length < 2) return title;
  // Trenner an den echten Positionen finden
  const seps = title.match(new RegExp(SEP.source, 'g')) ?? [];
  const matchesSite = (seg: string) => {
    const n = norm(seg);
    if (!n) return false;
    return cands.some(
      (c) =>
        n === c ||
        (n.length >= 3 && (c.includes(n) || n.includes(c)) && Math.min(n.length, c.length) / Math.max(n.length, c.length) > 0.5) ||
        // "NZZ Nachrichten", "SRF News": Segment beginnt/endet mit dem Seitennamen und ist kurz
        (c.length >= 3 && seg.trim().split(/\s+/).length <= 3 && (n.startsWith(c) || n.endsWith(c))),
    );
  };
  const looksLikeSiteTag = (seg: string) => aggressive && seg.trim().split(/\s+/).length <= 3 && seg.length <= 28;
  // Hinten
  const last = parts[parts.length - 1];
  const rest = parts.slice(0, -1);
  if ((matchesSite(last) || looksLikeSiteTag(last)) && rest.join(' ').length >= 12) {
    let out = rest[0];
    for (let i = 1; i < rest.length; i++) out += seps[i - 1] + rest[i];
    return out.trim();
  }
  // Vorne
  const first = parts[0];
  if (matchesSite(first) && parts.slice(1).join(' ').length >= 12) {
    let out = parts[1];
    for (let i = 2; i < parts.length; i++) out += seps[i - 1] + parts[i];
    return out.trim();
  }
  return title;
}

const BOT_WALL_TITLE =
  /^(just a moment|attention required|access denied|forbidden|403|404|error|are you a robot|robot check|bot verification|verifying you are human|ddos protection|security check|one more step|please wait|zugriff verweigert|page not found|seite nicht gefunden|nicht gefunden|cloudflare)/i;

export function looksLikeBlockedPage(doc: Document, htmlLen: number): boolean {
  const title = cleanText(doc.querySelector('title')?.textContent);
  if (title && BOT_WALL_TITLE.test(title)) return true;
  const hasMeta = !!doc.querySelector('meta[property^="og:"], meta[name^="citation_"], script[type="application/ld+json"]');
  if (!hasMeta && htmlLen < 1500 && !doc.querySelector('article, main, p')) return true;
  return false;
}

function pagesFrom(first?: string, last?: string): string | undefined {
  if (!first) return undefined;
  return normalizePages(last && last !== first ? `${first}-${last}` : first);
}

export function typeFromExtraction(ex: PageExtraction, host: string, url: string): SourceType {
  const t = new Set(ex.ldTypes);
  const og = (ex.ogType ?? '').toLowerCase();
  if (/wikipedia\.org$/.test(host)) return 'wikipedia';
  if (ex.journal || t.has('scholarlyarticle') || t.has('medicalscholarlyarticle')) return 'zeitschriftenartikel';
  if (t.has('podcastepisode') || /podcasts\.apple\.com|open\.spotify\.com\/episode|podcast/.test(host + url.slice(0, 80))) return 'podcast';
  if (t.has('videoobject') || og.startsWith('video') || /(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/.test(host)) return 'video';
  if (t.has('book') || og === 'book') return 'buch';
  if (t.has('imageobject') && !t.has('article') && !t.has('newsarticle')) return 'bild';
  if (['newsarticle', 'reportagenewsarticle', 'analysisnewsarticle', 'backgroundnewsarticle', 'opinionnewsarticle', 'liveblogposting'].some((x) => t.has(x))) return 'online-zeitung';
  // Bekannte Newsseiten gelten auch ohne JSON-LD als Online-Zeitung (Warnungen folgen aus fehlenden Feldern).
  if (isNewsDomain(host)) return 'online-zeitung';
  return 'webseite';
}

/** Baut SourceData aus extrahierten Rohwerten. */
export function buildFromExtraction(ex: PageExtraction, url: string, now: Date): SourceData {
  const host = hostOf(url);
  const type = typeFromExtraction(ex, host, url);
  const src = emptySource(type, now);
  src.url = url;
  const known = newsSiteFor(host);
  const domainName = siteNameFromDomain(host);
  const siteName = ex.siteName ? cleanText(ex.siteName) : known?.name ?? domainName;
  src.siteName = siteName;
  src.confidence.siteName = ex.siteName || known ? 'high' : 'low';

  // Titel
  if (ex.title) {
    const sitesForStrip = [ex.siteName ?? '', known?.name ?? '', domainName, host.split('.')[0], ex.journal ?? ''];
    let title = stripSiteSuffix(ex.title, sitesForStrip, ex.titleSource === 'title');
    title = title.replace(/\s+/g, ' ').trim();
    src.title = title;
    src.confidence.title = ex.titleSource === 'citation' || ex.titleSource === 'jsonld' || ex.titleSource === 'og' ? 'high' : 'low';
  }

  // Autoren
  const ctx: NameCtx = { siteName: ex.siteName ?? known?.name, domain: host };
  const authors: Person[] = parseAuthors(ex.authors, ctx);
  src.authors = authors;
  if (authors.length) src.confidence.authors = ex.authorSource === 'dom' || ex.authorSource === 'meta' ? 'low' : 'high';

  // Daten
  const pub = parseDate(ex.published, now);
  if (pub) {
    src.published = pub;
    src.confidence.published = ex.publishedSource === 'time' ? 'low' : pub.day ? 'high' : 'low';
  }
  const upd = parseDate(ex.modified, now);
  if (upd && (!pub || upd.year !== pub.year || upd.month !== pub.month || upd.day !== pub.day)) src.updated = upd;

  // Container
  if (type === 'zeitschriftenartikel') {
    src.containerTitle = ex.journal ?? siteName;
    src.confidence.containerTitle = ex.journal ? 'high' : 'low';
    if (ex.volume) src.volume = ex.volume;
    if (ex.issue) src.issue = ex.issue;
    const pages = pagesFrom(ex.firstPage, ex.lastPage);
    if (pages) src.pages = pages;
  } else {
    src.containerTitle = siteName;
    src.confidence.containerTitle = src.confidence.siteName;
  }
  if (ex.publisher) src.publisher = cleanText(ex.publisher);
  if (ex.doi) src.doi = ex.doi.trim();
  if (ex.isbn) {
    const digits = ex.isbn.replace(/[^0-9Xx]/g, '');
    if (digits.length === 13 || digits.length === 10) src.isbn = digits;
  }
  const dur = parseIsoDuration(ex.duration);
  if (dur) src.duration = dur;
  if (type === 'video') src.platform = domainName;

  // Hinweise
  if (!src.title) addWarning(src, 'Kein Titel gefunden – bitte ergänzen.');
  else if (src.confidence.title === 'low') addWarning(src, 'Der Titel ist unsicher – bitte mit der Seite vergleichen.');
  if (!src.authors.length) addWarning(src, 'Kein Autor gefunden – bitte prüfen.');
  else if (src.confidence.authors === 'low') addWarning(src, 'Der Autor wurde nur indirekt erkannt – bitte prüfen.');
  if (!src.published) addWarning(src, 'Kein Veröffentlichungsdatum gefunden – bitte prüfen.');
  if (src.authors.length && src.authors.every((a) => a.isOrganization) && type !== 'wikipedia') {
    addWarning(src, 'Als Autor wurde eine Organisation erkannt (z. B. Redaktion) – bitte prüfen.');
  }
  return src;
}

/** Komplettpfad: HTML-String -> SourceData. Benötigt DOMParser. */
export function parseHtmlToSource(html: string, url: string, now: Date): { source: SourceData; blocked: boolean } {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocked = looksLikeBlockedPage(doc, html.length);
  const ex = extractFromDocument(doc, url);
  return { source: buildFromExtraction(ex, url, now), blocked };
}
