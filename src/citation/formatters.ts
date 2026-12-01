import type {
  CitationData,
  CitationOutput,
  CitationType,
  EntryOptions,
  FootnoteOptions,
} from './types';
import type { SourceType } from '../types';
import { suggestKeyword } from './keyword';
import {
  clean,
  escapeHtml,
  finish,
  formatAccessed,
  formatDate,
  formatEdition,
  formatFamilyNames,
  formatPages,
  formatPersons,
  hasPersons,
  joinTitle,
  normalizeDoi,
  stripQuotes,
  titleWithSubtitle,
} from './util';

/*
 * Bekannte Unregelmässigkeiten im offiziellen PDF (5. Aufl. 2025); wir folgen den BEISPIELEN:
 *  - Platzhalter "Namen(n)", "Vornamen(n)" = Nachname, Vorname.
 *  - Muster "Veröffentlichungsdatum – TT.MM.JJJJ" / "abgerufen am – TT.MM.JJJJ": der Strich ist
 *    nur Platzhalter, in den Beispielen steht das Datum ohne Strich; Blog-Muster hat "-" statt "–".
 *  - Sammelband/Beitrag ohne Untertitel: Punkt statt Komma vor dem Ort (siehe bookCore).
 *  - Zeitschrift: "Titel 56, Nr. 1" (Berni) vs. "Titel, Jg. 51, Nr. 4" (Ott) (siehe entryZeitschrift).
 *  - Film: "Dream Works" ist Original-Schreibweise; Serie/Game/Musik/Interview/Brief sind NICHT implementiert.
 *  - Social-Media-Fussnote und Video-Fussnote: "Username"/Nachname, nicht Account-Name.
 */

// ======================================================================
// Typ-Auflösung
// ======================================================================

const CITATION_TYPES: readonly CitationType[] = [
  'buch', 'sammelband', 'sammelband-beitrag', 'zeitschriftenartikel', 'zeitungsartikel',
  'online-zeitung', 'webseite', 'wikipedia', 'online-lexikon', 'blog', 'social-media',
  'ebook', 'video', 'film', 'podcast', 'bild', 'ki',
  'hochschulschrift', 'lexikonartikel', 'musikalbum', 'lied', 'radiobeitrag', 'tv-sendung', 'serie',
  'game', 'mail', 'interview', 'gesetz', 'foto', 'foto-agentur', 'grafik',
];

/** Mapping von SourceType (src/types.ts) auf CitationType. 'andere' -> 'webseite'. */
export function toCitationType(t: SourceType | CitationType | undefined): CitationType {
  if (t && (CITATION_TYPES as readonly string[]).includes(t)) return t as CitationType;
  return 'webseite';
}

// ======================================================================
// Kontext
// ======================================================================

interface Ctx {
  d: CitationData;
  warnings: string[];
  warn(msg: string): void;
}

function ctx(d: CitationData): Ctx {
  const warnings: string[] = [];
  return {
    d,
    warnings,
    warn(msg) {
      if (!warnings.includes(msg)) warnings.push(msg);
    },
  };
}

// ----------------------------------------------------------------------
// Redundanter Organisations-Autor (z.B. "SRF" bei Container "Schweizer Radio und Fernsehen (SRF)")
// ----------------------------------------------------------------------

const NO_AUTHOR_WARNING = 'Kein Autor angegeben – Eintrag beginnt mit dem Titel (Regel 3.2)';
const ORG_STOPWORDS = new Set(['und', 'and', 'der', 'die', 'das', 'de', 'la', 'le', 'the', 'of', 'für', 'fur', '&']);

function orgTokens(s: string): string[] {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** Varianten eines Namens: ganz, ohne Klammer, nur Klammerinhalt (jeweils als Wortliste). */
function orgForms(s: string): string[][] {
  const forms = [orgTokens(s)];
  const paren = /\(([^)]+)\)/.exec(s);
  if (paren) {
    forms.push(orgTokens(s.replace(/\([^)]*\)/g, ' ')));
    forms.push(orgTokens(paren[1]!));
  }
  return forms.filter((f) => f.length);
}

function initials(tokens: string[]): string {
  return tokens
    .filter((t) => !ORG_STOPWORDS.has(t))
    .map((t) => t[0])
    .join('');
}

/** Gleicher oder fast gleicher Name (Gross-/Kleinschreibung, Klammern, Abkürzung, Wortanfang). */
export function sameOrganisation(a: string, b: string): boolean {
  const fa = orgForms(a);
  const fb = orgForms(b);
  for (const x of fa) {
    for (const y of fb) {
      if (x.join(' ') === y.join(' ')) return true;
      const [short, long] = x.length <= y.length ? [x, y] : [y, x];
      if (short.length === 1 && short[0]!.length <= 6 && short[0] === initials(long)) return true; // Akronym
      const prefixOk = short.length >= 2 || (short[0]!.length <= 5 && short[0] === long[0]); // "SRF" / "SRF News"
      if (prefixOk && short.every((t, i) => long[i] === t)) return true; // gleicher Wortanfang
    }
  }
  return false;
}

/** Entfernt Organisations-Autoren, die nur den Namen der Website/Publikation wiederholen. */
function dropRedundantAuthors(d: CitationData): { data: CitationData; dropped: boolean } {
  const containers = [clean(d.containerTitle), clean(d.siteName)].filter(Boolean);
  if (!containers.length || !d.authors?.length) return { data: d, dropped: false };
  const keep = d.authors.filter((p) => {
    const isOrg = p.isOrganization || (!clean(p.given) && clean(p.family));
    if (!isOrg) return true;
    const name = clean(p.family);
    return !name || !containers.some((cn) => sameOrganisation(name, cn));
  });
  if (keep.length === d.authors.length) return { data: d, dropped: false };
  return { data: { ...d, authors: keep }, dropped: true };
}

/** Web-Typen, bei denen der Autor nicht den Namen der Website wiederholen soll. */
const WEB_TYPES: ReadonlySet<CitationType> = new Set<CitationType>(['webseite', 'online-zeitung', 'blog', 'online-lexikon', 'wikipedia']);

function ctxFor(data: CitationData, t: CitationType): Ctx {
  if (!WEB_TYPES.has(t)) return ctx(data);
  const r = dropRedundantAuthors(data);
  const c = ctx(r.data);
  if (r.dropped && !hasPersons(r.data.authors)) c.warn(NO_AUTHOR_WARNING);
  return c;
}

function out(c: Ctx, text: string): CitationOutput {
  const t = finish(text);
  return { text: t, html: escapeHtml(t), warnings: c.warnings };
}

/** Pflichtfeld: Wert oder '' (mit Warnung). */
function need(c: Ctx, value: string | undefined, label: string): string {
  const v = clean(value);
  if (!v) c.warn(`${label} fehlt.`);
  return v;
}

function titleOf(c: Ctx): string {
  const t = titleWithSubtitle(c.d.title, c.d.subtitle);
  if (!t) c.warn('Titel fehlt.');
  return t;
}

/** Erscheinungsjahr oder "o.J." */
function yearOf(c: Ctx): string {
  const y = c.d.published?.year ?? c.d.updated?.year;
  if (!y) {
    c.warn('Erscheinungsjahr fehlt, "o.J." eingesetzt.');
    return 'o.J.';
  }
  return String(y);
}

/** Veröffentlichungsdatum (oder neuestes Aktualisierungsdatum) oder "o.J." */
function dateOf(c: Ctx, what = 'Veröffentlichungsdatum'): string {
  const s = formatDate(c.d.published) ?? formatDate(c.d.updated);
  if (!s) {
    c.warn(`${what} fehlt, "o.J." eingesetzt.`);
    return 'o.J.';
  }
  return s;
}

function accessedDate(c: Ctx): string {
  if (c.d.accessed) return formatAccessed(c.d.accessed);
  const n = new Date();
  c.warn('Abrufdatum fehlt, heutiges Datum eingesetzt.');
  return formatAccessed({ year: n.getFullYear(), month: n.getMonth() + 1, day: n.getDate() });
}

/** "URL, abgerufen am TT.MM.JJJJ" (ohne Schlusspunkt). Ohne URL: '' + Warnung. */
function urlPart(c: Ctx): string {
  const url = clean(c.d.url);
  if (!url) {
    c.warn('URL fehlt.');
    return '';
  }
  return `${url}, abgerufen am ${accessedDate(c)}`;
}

/** Ort: Verlag, mit o.O.-Ersatz. */
function placePublisher(c: Ctx): string {
  const place = clean(c.d.place);
  const pub = clean(c.d.publisher);
  if (!place) c.warn('Erscheinungsort fehlt, "o.O." eingesetzt.');
  if (!pub) c.warn('Verlag fehlt.');
  const pl = place || 'o.O.';
  return pub ? `${pl}: ${pub}` : pl;
}

/** "Jahr" oder "Jahr (2. Auflage)" */
function yearEdition(c: Ctx): string {
  const y = yearOf(c);
  const ed = formatEdition(c.d.edition);
  if (clean(c.d.edition) && !ed && !/^\s*(1\b|1\.|erst)/i.test(clean(c.d.edition))) {
    c.warn('Auflage nicht erkannt und weggelassen (Angabe erst ab der 2. Auflage).');
  }
  return ed ? `${y} (${ed})` : y;
}

/** Satz anhängen: genau ein Punkt dazwischen ("o.J." + ". URL" -> "o.J. URL"). */
function dot(a: string, b: string): string {
  if (!b) return a;
  return /\.$/.test(a) ? `${a} ${b}` : `${a}. ${b}`;
}

function pagesSuffix(raw: string | undefined): string {
  const p = formatPages(raw);
  return p ? `, ${p}` : '';
}

/** Autor-Teil bei Webquellen: ohne Autor beginnt der Eintrag mit dem Titel (Regel 3.2). */
function webLead(c: Ctx): string {
  if (!hasPersons(c.d.authors)) {
    c.warn(NO_AUTHOR_WARNING);
    return '';
  }
  return formatPersons(c.d.authors);
}

function lead(c: Ctx): string {
  if (!hasPersons(c.d.authors)) {
    c.warn('Autor/-in fehlt: Der Eintrag beginnt mit dem Titel bzw. der Organisation.');
    return '';
  }
  return formatPersons(c.d.authors);
}

/** Herausgebende: editors, sonst authors (z.B. beim Sammelband). */
function editorsOf(c: Ctx): { full: string; short: string } {
  const list = hasPersons(c.d.editors) ? c.d.editors : c.d.authors;
  if (!hasPersons(list)) {
    c.warn('Herausgeber/-in fehlt.');
    return { full: '', short: '' };
  }
  return { full: `${formatPersons(list)} (Hg.)`, short: `${formatFamilyNames(list)} (Hg.)` };
}

// ======================================================================
// Quellenverzeichnis
// ======================================================================

/** Titelblock vor "Ort: Verlag": mit Untertitel "T. S, " ; ohne Untertitel "T. " (so in den Beispielen Kortüm/Hugger). */
function bookCore(c: Ctx): string {
  // KNOWN PDF QUIRK: Das Muster lautet "Titel. Untertitel, Ort: Verlag", aber die Beispiele
  // ohne Untertitel (Kortüm "Krieg im Mittelalter. Berlin: ...", Rummler/Hugger
  // "Digitale Jugendkulturen. Wiesbaden: ...") setzen einen PUNKT vor den Ort. Wir folgen
  // den Beispielen: mit Untertitel ", Ort", ohne Untertitel ". Ort".
  const sep = clean(c.d.subtitle) ? ',' : '.';
  return `${joinTitle(titleOf(c), sep, placePublisher(c))}, ${yearEdition(c)}`;
}

function entryBuch(c: Ctx): string {
  const l = lead(c);
  const core = bookCore(c);
  if (!l) return core;
  return `${l}: ${core}`;
}

function entrySammelband(c: Ctx): string {
  const ed = editorsOf(c);
  const core = bookCore(c);
  return ed.full ? `${ed.full}: ${core}` : core;
}

function entryBeitrag(c: Ctx): string {
  const l = lead(c);
  const beitrag = titleOf(c);
  const ed = editorsOf(c);
  const cont = clean(c.d.containerTitle);
  if (!cont) c.warn('Titel des Sammelbandes fehlt.');
  // Sammelband-Titel: Untertitel steckt im containerTitle ("Titel. Untertitel")
  const hasSub = /[^.]\. \S/.test(cont);
  const contPart = joinTitle(cont, hasSub ? ',' : '.', placePublisher(c));
  const edPart = ed.full ? `${ed.full}: ` : '';
  const pages = pagesSuffix(c.d.pages);
  if (!pages) c.warn('Seitenangabe des Beitrags fehlt.');
  const tail = `in: ${edPart}${contPart}, ${yearEdition(c)}${pages}`;
  const head = joinTitle(beitrag, ',', tail);
  return l ? `${l}: ${head}` : head;
}

function entryZeitschrift(c: Ctx): string {
  const l = lead(c);
  const title = titleOf(c);
  const journal = need(c, c.d.containerTitle, 'Titel der Zeitschrift');
  const vol = clean(c.d.volume);
  const iss = clean(c.d.issue);
  // KNOWN PDF QUIRK: Berni "Journal of Contemporary History 56, Nr. 1" (Band ohne Komma, ohne "Jg.")
  // vs. Ott "Psychologie heute, Jg. 51, Nr. 4". Regel: Band, der mit "Jg."/"Bd." beginnt, wird
  // mit Komma angeschlossen, eine blosse Zahl direkt hinter den Titel gesetzt.
  let journalPart = journal;
  if (vol) journalPart += /^(jg|bd|jahrgang|band)\b/i.test(vol) ? `, ${vol}` : ` ${vol}`;
  if (iss) journalPart += `, ${/^(nr|no|heft|h)\b/i.test(iss) ? iss : `Nr. ${iss}`}`;
  journalPart += ` (${yearOf(c)})`;
  let tail = `in: ${journalPart}${pagesSuffix(c.d.pages)}`;
  const doi = normalizeDoi(c.d.doi);
  const url = clean(c.d.url);
  if (doi) tail += `. DOI: ${doi}`;
  if (url) tail += `. ${urlPart(c)}`;
  const head = joinTitle(title, ',', tail);
  return l ? `${l}: ${head}` : head;
}

function entryZeitung(c: Ctx): string {
  const l = lead(c);
  const title = titleOf(c);
  const paper = need(c, c.d.containerTitle, 'Name der Zeitung');
  const tail = `in: ${paper}, ${dateOf(c, 'Erscheinungsdatum')}${pagesSuffix(c.d.pages)}`;
  const head = joinTitle(title, ',', tail);
  return l ? `${l}: ${head}` : head;
}

/**
 * Gemeinsames Muster "[Autor: ]Titel, in: Container, Datum. URL, abgerufen am X."
 * (online-zeitung 3.3, blog 3.5, online-lexikon 3.7, webseite/wikipedia ohne Autor 3.2).
 */
function entryWebIn(c: Ctx, containerLabel: string, containerOptional = false): string {
  const l = webLead(c);
  const title = titleOf(c);
  const container = clean(c.d.containerTitle) || clean(c.d.siteName);
  if (!container && !containerOptional) c.warn(`${containerLabel} fehlt.`);
  const date = dateOf(c);
  const mid = container ? `in: ${container}, ${date}` : date;
  const url = urlPart(c);
  const body = dot(joinTitle(title, ',', mid), url);
  return l ? `${l}: ${body}` : body;
}

function entryWebseite(c: Ctx): string {
  if (!hasPersons(c.d.authors)) {
    // 3.2 Webquelle ohne Autorschaft
    c.warn(NO_AUTHOR_WARNING);
    return entryWebInNoWarn(c, 'Name der Website', true);
  }
  // 3.1 Webquelle mit Autor/-in; Website/Organisation nach dem Titel (Beispiel Slat)
  const l = formatPersons(c.d.authors);
  const title = titleOf(c);
  const site = clean(c.d.siteName) || clean(c.d.containerTitle);
  const titleSite = site ? joinTitle(title, '.', site) : title;
  const date = dateOf(c);
  const url = urlPart(c);
  return `${l}: ${dot(joinTitle(titleSite, ',', date), url)}`;
}

/** wie entryWebIn, aber ohne die "Autor fehlt"-Warnung von lead() */
function entryWebInNoWarn(c: Ctx, containerLabel: string, containerOptional: boolean): string {
  const title = titleOf(c);
  const container = clean(c.d.containerTitle) || clean(c.d.siteName);
  if (!container && !containerOptional) c.warn(`${containerLabel} fehlt.`);
  const date = dateOf(c);
  const mid = container ? `in: ${container}, ${date}` : date;
  const url = urlPart(c);
  return dot(joinTitle(title, ',', mid), url);
}

function entryWikipedia(c: Ctx): string {
  if (!clean(c.d.containerTitle) && !clean(c.d.siteName)) {
    c.d = { ...c.d, containerTitle: 'Wikipedia' };
  }
  if (hasPersons(c.d.authors)) return entryWebIn(c, 'Name des Lexikons');
  return entryWebInNoWarn(c, 'Name des Lexikons', false);
}

function entryOnlineLexikon(c: Ctx): string {
  return entryWebIn(c, 'Titel des Lexikons');
}

function entryOnlineZeitung(c: Ctx): string {
  return entryWebIn(c, 'Name der Publikation');
}

function entryBlog(c: Ctx): string {
  return entryWebIn(c, 'Name des Blogs');
}

/** Social-Media-Kurzform: erste 8 Wörter + " «…»". */
export function socialTitleFromText(text: string | undefined, words = 8): string {
  const w = clean(text).split(' ').filter(Boolean);
  if (w.length === 0) return '';
  return `${w.slice(0, words).join(' ')} «…»`;
}

function socialTitle(c: Ctx): string {
  const t = clean(c.d.title);
  if (t) return t;
  const derived = socialTitleFromText(c.d.postText);
  if (!derived) c.warn('Titel bzw. Text des Beitrags fehlt.');
  return derived;
}

function entrySocial(c: Ctx): string {
  const l = lead(c);
  const acc = clean(c.d.account);
  const who = l ? (acc ? `${l} [${acc}]` : l) : acc ? `[${acc}]` : '';
  const title = socialTitle(c);
  const platform = need(c, c.d.platform, 'Social-Media-Plattform');
  const date = dateOf(c);
  const mid = platform ? `${platform}, ${date}` : date;
  const url = urlPart(c);
  const body = dot(joinTitle(title, ',', mid), url);
  return who ? `${who}: ${body}` : body;
}

function identifier(c: Ctx): string {
  const doi = normalizeDoi(c.d.doi);
  const isbn = clean(c.d.isbn);
  const parts: string[] = [];
  if (doi) parts.push(`DOI: ${doi}`);
  if (isbn) parts.push(`ISBN: ${isbn}`);
  return parts.join('. ');
}

function entryEbook(c: Ctx): string {
  const l = lead(c);
  const title = titleOf(c) ;
  const place = placePublisher(c);
  const core = `${joinTitle(`${title} (E-Book)`, ',', place)}, ${yearEdition(c)}`;
  const id = identifier(c);
  const url = clean(c.d.url) ? urlPart(c) : '';
  if (!id && !url) c.warn('ISBN, DOI oder URL fehlt (bei E-Books obligatorisch).');
  const body = dot(dot(core, id), url);
  return l ? `${l}: ${body}` : body;
}

function entryVideo(c: Ctx): string {
  const l = lead(c);
  const title = titleOf(c);
  const date = dateOf(c);
  const url = urlPart(c);
  const body = dot(joinTitle(title, ',', date), url);
  return l ? `${l}: ${body}` : body;
}

function entryFilm(c: Ctx): string {
  const l = lead(c);
  const title = titleOf(c);
  const parts = [clean(c.d.publisher), clean(c.d.country), yearOf(c)].filter(Boolean);
  if (!clean(c.d.publisher)) c.warn('Anbieter (Produktionsfirma) fehlt.');
  if (!clean(c.d.country)) c.warn('Produktionsland fehlt.');
  const body = joinTitle(title, '.', parts.join(', '));
  return l ? `${l}: ${body}` : body;
}

function entryPodcast(c: Ctx): string {
  const l = lead(c);
  const title = titleOf(c);
  const pod = need(c, c.d.containerTitle, 'Titel des Podcasts');
  const date = dateOf(c);
  const url = urlPart(c);
  const mid = pod ? `in: ${pod}. ${date}` : date;
  const body = dot(joinTitle(title, ',', mid), url);
  return l ? `${l}: ${body}` : body;
}

function figure(opts?: EntryOptions): string {
  return `Abb. ${opts?.figureNumber ?? 1}: `;
}

function entryBild(c: Ctx, opts?: EntryOptions): string {
  const l = lead(c);
  const title = titleOf(c);
  const site = clean(c.d.siteName) || clean(c.d.publisher) || clean(c.d.containerTitle);
  const titleSite = site ? joinTitle(title, '.', site) : title;
  const date = dateOf(c, 'Aufnahmedatum');
  const url = urlPart(c);
  const body = dot(joinTitle(titleSite, ',', date), url);
  return `${figure(opts)}${l ? `${l}: ` : ''}${body}`;
}

const AI_VERSION_NUM = /^v?\d[\w.\-]*$/i;

function aiName(c: Ctx): string {
  return need(c, c.d.aiName ?? c.d.authors?.[0]?.family, 'Name der KI');
}

function aiVersion(c: Ctx): string {
  const v = clean(c.d.aiVersion);
  if (!v) {
    c.warn('Version der KI fehlt.');
    return '';
  }
  return AI_VERSION_NUM.test(v) ? `Version ${v.replace(/^v/i, '')}` : v;
}

function aiDate(c: Ctx): string {
  const s = formatDate(c.d.communicationDate) ?? formatDate(c.d.published);
  if (s) return s;
  c.warn('Datum der Kommunikation fehlt, Abrufdatum eingesetzt.');
  return c.d.accessed ? formatAccessed(c.d.accessed) : accessedDate(c);
}

function promptText(c: Ctx): string {
  const p = stripQuotes(c.d.prompt ?? '');
  if (!p) c.warn('Prompt fehlt.');
  return p;
}

function entryKi(c: Ctx): string {
  const name = aiName(c);
  const ver = aiVersion(c);
  const prompt = promptText(c);
  const usage = clean(c.d.usage);
  if (!usage) c.warn('Art der Übernahme fehlt.');
  const who = ver ? `${name} (${ver})` : name;
  const head = `${who}: «${prompt}», ${aiDate(c)}`;
  return usage ? `${head}. ${usage}` : head;
}


// ---- weitere Typen (manuelle Eingabe) --------------------------------

function entryHochschulschrift(c: Ctx): string {
  const l = lead(c);
  const parts = [
    titleOf(c),
    clean(c.d.thesisType) || (c.warn('Art der Hochschulschrift fehlt.'), ''),
    clean(c.d.publisher) || (c.warn('Hochschule/Universität fehlt.'), ''),
    `${clean(c.d.place) || (c.warn('Ort fehlt, "o.O." eingesetzt.'), 'o.O.')}, ${yearOf(c)}`,
  ].filter(Boolean);
  const body = parts.reduce((a, b) => joinTitle(a, '.', b));
  return l ? `${l}: ${body}` : body;
}

function entryLexikonartikel(c: Ctx): string {
  const l = lead(c);
  const title = titleOf(c);
  const edFull = hasPersons(c.d.editors) ? `${formatPersons(c.d.editors)} (Hg.)` : '';
  const cont = need(c, c.d.containerTitle, 'Titel des Lexikons');
  const vol = clean(c.d.volume);
  const volPart = vol ? (/^(bd|band)\b/i.test(vol) ? vol : `Bd. ${vol}`) : '';
  const hasSub = /[^.]\. \S/.test(cont);
  let contPart = cont;
  if (volPart) contPart = joinTitle(contPart, ',', volPart);
  contPart = joinTitle(contPart, hasSub || volPart ? ',' : '.', placePublisher(c));
  const pages = pagesSuffix(c.d.pages);
  if (!pages) c.warn('Seiten- oder Spaltenangabe fehlt.');
  const tail = `in: ${edFull ? `${edFull}: ` : ''}${contPart}, ${yearOf(c)}${pages}`;
  const head = joinTitle(title, ',', tail);
  return l ? `${l}: ${head}` : head;
}

function entryMusikalbum(c: Ctx): string {
  const l = lead(c);
  const label = need(c, c.d.publisher, 'Plattenfirma/Label');
  const body = joinTitle(joinTitle(titleOf(c), '.', label), ',', yearOf(c));
  return l ? `${l}: ${body}` : body;
}

function entryLied(c: Ctx): string {
  const l = lead(c);
  const album = need(c, c.d.containerTitle, 'Albumtitel');
  const label = need(c, c.d.publisher, 'Plattenfirma/Label');
  let body = titleOf(c);
  if (album) body = joinTitle(body, '.', album);
  if (label) body = joinTitle(body, '.', label);
  body = joinTitle(body, ',', yearOf(c));
  return l ? `${l}: ${body}` : body;
}

function entryRadio(c: Ctx): string {
  const l = lead(c);
  const sender = need(c, c.d.publisher, 'Sender');
  const show = clean(c.d.containerTitle);
  const mid = [sender, show].filter(Boolean).join(', ');
  const body = joinTitle(joinTitle(titleOf(c), '.', mid), ',', dateOf(c, 'Sendedatum'));
  return l ? `${l}: ${body}` : body;
}

function entryTv(c: Ctx): string {
  const l = lead(c);
  const show = need(c, c.d.containerTitle, 'Name der Sendung');
  const sender = clean(c.d.publisher);
  if (!sender) c.warn('Sender fehlt.');
  const showPart = sender ? joinTitle(`in: ${show}`, '.', sender) : `in: ${show}`;
  const body = dot(joinTitle(titleOf(c), ',', `${showPart}, ${dateOf(c, 'Sendedatum')}`), urlPart(c));
  return l ? `${l}: ${body}` : body;
}

function entrySerie(c: Ctx): string {
  const roles: string[] = [];
  if (hasPersons(c.d.writers)) roles.push(`Drehbuch: ${formatPersons(c.d.writers)}`);
  if (hasPersons(c.d.producers)) roles.push(`${clean(c.d.producerRole) || 'Produzent/-in'}: ${formatPersons(c.d.producers)}`);
  const title = need(c, c.d.title, 'Folgentitel');
  const series = need(c, c.d.containerTitle, 'Serientitel');
  const bits = [series];
  if (clean(c.d.season)) bits.push(`Staffel ${clean(c.d.season)}`);
  if (clean(c.d.episode)) bits.push(`Folge ${clean(c.d.episode)}`);
  const plat = clean(c.d.platform);
  if (!plat) c.warn('Streamingplattform fehlt.');
  bits.push(`${plat ? `${plat} ` : ''}${yearOf(c)}`);
  const head = `«${stripQuotes(title)}».`;
  const rolePart = roles.length ? ` ${roles.join(', ')}.` : '';
  bits.push(`abgerufen am ${accessedDate(c)}`);
  return `${head}${rolePart} ${bits.join(', ')}`;
}

function entryGame(c: Ctx): string {
  const l = hasPersons(c.d.authors) ? `${formatPersons(c.d.authors)}: ` : '';
  const pub = clean(c.d.publisher);
  if (!pub) c.warn('Produktionsfirma fehlt.');
  const plat = clean(c.d.platform);
  let body = titleOf(c);
  if (pub) body = joinTitle(body, '.', pub);
  const tail = `${plat ? `(${plat}) ` : ''}${yearOf(c)}`;
  body = /\.$/.test(body) ? `${body} ${tail}` : `${body}. ${tail}`;
  const url = clean(c.d.url) ? urlPart(c) : '';
  return `${l}${dot(body, url)}`;
}

function entryMail(c: Ctx): string {
  const l = lead(c);
  const kind = clean(c.d.correspondence) || 'Mail';
  const body = joinTitle(titleOf(c), ',', `${kind} vom ${dateOf(c, 'Datum')}`);
  return l ? `${l}: ${body}` : body;
}

function intervieweeName(c: Ctx): string {
  const p = c.d.interviewee;
  const n = [clean(p?.given), clean(p?.family)].filter(Boolean).join(' ');
  if (!n) c.warn('Name der befragten Person fehlt.');
  return n;
}

function entryInterview(c: Ctx): string {
  const l = lead(c);
  const place = clean(c.d.place);
  if (!place) c.warn('Ort des Interviews fehlt.');
  const body = `Interview mit ${intervieweeName(c)}${place ? `, ${place}` : ''}, ${dateOf(c, 'Datum des Interviews')}`;
  return l ? `${l}: ${body}` : body;
}

function personNatural(list: CitationData['authors']): string {
  return (list ?? []).map((p) => [clean(p.given), clean(p.family)].filter(Boolean).join(' ')).filter(Boolean).join('/');
}

function entryFoto(c: Ctx, o?: EntryOptions): string {
  let body = titleOf(c);
  if (clean(c.d.shotLocation)) body = joinTitle(body, '.', clean(c.d.shotLocation));
  if (hasPersons(c.d.authors)) body = joinTitle(body, '.', `Aufnahme von ${personNatural(c.d.authors)}`);
  else c.warn('Fotograf/-in fehlt.');
  const place = clean(c.d.place);
  if (!place) c.warn('Ort der Aufnahme fehlt.');
  body = joinTitle(body, '.', `${place ? `${place}, ` : ''}${dateOf(c, 'Aufnahmedatum')}`);
  return `${figure(o)}${body}`;
}

function entryFotoAgentur(c: Ctx, o?: EntryOptions): string {
  const l = lead(c);
  const agency = [clean(c.d.publisher), clean(c.d.imageId)].filter(Boolean).join(' ');
  if (!agency) c.warn('Agentur und Bildnummer fehlen.');
  const body = joinTitle(agency ? joinTitle(titleOf(c), '.', agency) : titleOf(c), ',', dateOf(c, 'Aufnahmedatum'));
  return `${figure(o)}${l ? `${l}: ` : ''}${body}`;
}

function grafikCore(c: Ctx): string {
  const src = need(c, c.d.dataSource, 'Datenquelle');
  const t = src ? joinTitle(titleOf(c), '.', `Datenquelle: ${src}`) : titleOf(c);
  return joinTitle(t, ',', dateOf(c));
}

function entryGrafik(c: Ctx, o?: EntryOptions): string {
  return `${figure(o)}${dot(grafikCore(c), urlPart(c))}`;
}

/** Gesetz: nur Fussnote, kein Eintrag im Quellenverzeichnis. */
function entryGesetz(c: Ctx): string {
  c.warn('Gesetze erscheinen nur in der Fussnote, nicht im Quellenverzeichnis.');
  return '';
}

const ENTRY: Record<CitationType, (c: Ctx, o?: EntryOptions) => string> = {
  buch: entryBuch,
  sammelband: entrySammelband,
  'sammelband-beitrag': entryBeitrag,
  zeitschriftenartikel: entryZeitschrift,
  zeitungsartikel: entryZeitung,
  'online-zeitung': entryOnlineZeitung,
  webseite: entryWebseite,
  wikipedia: entryWikipedia,
  'online-lexikon': entryOnlineLexikon,
  blog: entryBlog,
  'social-media': entrySocial,
  ebook: entryEbook,
  video: entryVideo,
  film: entryFilm,
  podcast: entryPodcast,
  bild: entryBild,
  ki: entryKi,
  hochschulschrift: entryHochschulschrift,
  lexikonartikel: entryLexikonartikel,
  musikalbum: entryMusikalbum,
  lied: entryLied,
  radiobeitrag: entryRadio,
  'tv-sendung': entryTv,
  serie: entrySerie,
  game: entryGame,
  mail: entryMail,
  interview: entryInterview,
  gesetz: entryGesetz,
  foto: entryFoto,
  'foto-agentur': entryFotoAgentur,
  grafik: entryGrafik,
};

/** Typen, die nicht im Quellenverzeichnis erscheinen (UI: "erscheint nur in der Fussnote"). */
export const ENTRY_NOT_IN_LIST: ReadonlySet<CitationType> = new Set<CitationType>(['gesetz']);

/** Quellenverzeichnis-Eintrag (bei Typ 'bild': Abbildungsverzeichnis-Eintrag). */
export function formatEntry(data: CitationData, type?: CitationType | SourceType, opts?: EntryOptions): CitationOutput {
  const t = toCitationType(type ?? data.type);
  const c = ctxFor(data, t);
  const text = ENTRY[t](c, opts);
  return out(c, text);
}

// ======================================================================
// Fussnote / Kurzbeleg
// ======================================================================

function keywordOf(c: Ctx, opts?: FootnoteOptions): string {
  const k = clean(opts?.keyword) || suggestKeyword(c.d.title, c.d.authors);
  if (!k) c.warn('Stichwort fehlt.');
  return k;
}

/** Autor-Teil der Fussnote: Nachnamen; ohne Autor ''. */
function fnAuthor(c: Ctx): string {
  return formatFamilyNames(c.d.authors);
}

/** "Name: Stichwort" oder (ohne Autor) vollständiger Titel. */
function fnLead(c: Ctx, opts?: FootnoteOptions): string {
  const a = fnAuthor(c);
  if (!a) {
    c.warn('Autor/-in fehlt: Die Fussnote beginnt mit dem Titel.');
    return titleWithSubtitle(c.d.title, c.d.subtitle);
  }
  return `${a}: ${keywordOf(c, opts)}`;
}

function fnYearPages(c: Ctx, opts?: FootnoteOptions): string {
  return `(${yearOf(c)})${pagesSuffix(opts?.pages)}`;
}

/** Webquelle: "Name: Stichwort, Datum" bzw. ohne Autor (3.2) "Titel, in: Website, Datum". */
function fnWeb(c: Ctx, o?: FootnoteOptions): string {
  if (fnAuthor(c)) return `${fnLead(c, o)}, ${dateOf(c)}`;
  c.warn(NO_AUTHOR_WARNING);
  const title = titleWithSubtitle(c.d.title, c.d.subtitle);
  if (!title) c.warn('Titel fehlt.');
  const site = clean(c.d.containerTitle) || clean(c.d.siteName);
  return joinTitle(title, ',', site ? `in: ${site}, ${dateOf(c)}` : dateOf(c));
}

const FOOTNOTE: Record<CitationType, (c: Ctx, o?: FootnoteOptions) => string> = {
  buch: (c, o) => `${fnLead(c, o)} ${fnYearPages(c, o)}`,
  ebook: (c, o) => `${fnLead(c, o)} ${fnYearPages(c, o)}`,
  'sammelband-beitrag': (c, o) => `${fnLead(c, o)} ${fnYearPages(c, o)}`,
  sammelband: (c, o) => {
    const ed = editorsOf(c);
    const lead = ed.short ? `${ed.short}: ${keywordOf(c, o)}` : keywordOf(c, o);
    return `${lead} ${fnYearPages(c, o)}`;
  },
  zeitschriftenartikel: (c, o) => `${fnLead(c, o)} ${fnYearPages(c, o)}`,
  zeitungsartikel: (c, o) =>
    `${fnLead(c, o)}, ${dateOf(c, 'Erscheinungsdatum')}${pagesSuffix(o?.pages)}`,
  'online-zeitung': (c, o) => fnWeb(c, o),
  blog: (c, o) => fnWeb(c, o),
  'online-lexikon': (c, o) => fnWeb(c, o),
  'social-media': (c, o) => `${fnLead(c, o)}, ${dateOf(c)}`,
  video: (c, o) => `${fnLead(c, o)}, ${dateOf(c)}`,
  podcast: (c, o) => `${fnLead(c, o)}, ${dateOf(c)}`,
  webseite: (c, o) => fnWeb(c, o),
  wikipedia: (c, o) => {
    if (fnAuthor(c)) return `${fnLead(c, o)}, ${dateOf(c)}`;
    const title = titleWithSubtitle(c.d.title, c.d.subtitle);
    const site = clean(c.d.containerTitle) || clean(c.d.siteName) || 'Wikipedia';
    return joinTitle(title, ',', `in: ${site}, ${dateOf(c)}`);
  },
  film: (c, o) => `${fnLead(c, o)} (${yearOf(c)})`,
  bild: (c, o) => {
    // Bildunterschrift (4.3): "Abb. N: Titel. Fotograf, Aufnahmedatum."
    const title = titleOf(c);
    const a = fnAuthor(c);
    const withAuthor = a ? joinTitle(title, '.', a) : title;
    return `${figure(o)}${joinTitle(withAuthor, ',', dateOf(c, 'Aufnahmedatum'))}`;
  },
  hochschulschrift: (c, o) => `${fnLead(c, o)} ${fnYearPages(c, o)}`,
  lexikonartikel: (c, o) => `${fnLead(c, o)} ${fnYearPages(c, o)}`,
  musikalbum: (c, o) => `${fnLead(c, o)} (${yearOf(c)})`,
  lied: (c, o) => `${fnLead(c, o)} (${yearOf(c)})`,
  radiobeitrag: (c, o) => `${fnLead(c, o)}, ${dateOf(c, 'Sendedatum')}`,
  'tv-sendung': (c, o) => `${fnLead(c, o)}, ${dateOf(c, 'Sendedatum')}`,
  serie: (c, o) => `${keywordOf(c, o)} (${yearOf(c)})`,
  // Beispiel "Story (2004)." : Fussnote ohne Autor, auch wenn der Eintrag einen hat
  game: (c, o) => `${keywordOf(c, o)} (${yearOf(c)})`,
  mail: (c, o) => `${fnLead(c, o)}, ${dateOf(c, 'Datum')}`,
  interview: (c) => `Interview mit ${intervieweeName(c)}, ${dateOf(c, 'Datum des Interviews')}`,
  // KNOWN PDF QUIRK: Die Beispiele (7.3) enden ohne Punkt, die Regel 1.2 verlangt immer einen Punkt.
  gesetz: (c) => {
    const ref = [clean(c.d.lawRef), clean(c.d.lawAbbr)].filter(Boolean).join(' ');
    if (!ref) c.warn('Fundstelle (z.B. § 123 Absatz 1) und Abkürzung fehlen.');
    return `${c.d.vgl ? 'Vgl. ' : ''}${ref}`;
  },
  foto: (c, o) => {
    let body = titleOf(c);
    if (clean(c.d.shotLocation)) body = joinTitle(body, '.', clean(c.d.shotLocation));
    return `${figure(o)}${joinTitle(body, ',', dateOf(c, 'Aufnahmedatum'))}`;
  },
  'foto-agentur': (c, o) => FOOTNOTE.bild(c, o),
  grafik: (c, o) => `${figure(o)}${grafikCore(c)}`,
  ki: (c, o) => {
    const name = aiName(c);
    let p = promptText(c);
    const n = o?.promptWords ?? 8;
    const words = p.split(' ');
    if (words.length > n) p = `${words.slice(0, n).join(' ').replace(/[,;:]+$/, '')} [...]`;
    return `${name}: «${p}», ${aiDate(c)}`;
  },
};

/**
 * Kurzbeleg für die Fussnote. `opts.keyword` = Stichwort, `opts.pages` = Seitenangabe
 * ("24", "24-26", "24f.", "Abs. 2").
 */
export function formatFootnote(
  data: CitationData,
  type?: CitationType | SourceType,
  opts?: FootnoteOptions,
): CitationOutput {
  const t = toCitationType(type ?? data.type);
  const c = ctxFor(data, t);
  const text = FOOTNOTE[t](c, opts);
  return out(c, text);
}
