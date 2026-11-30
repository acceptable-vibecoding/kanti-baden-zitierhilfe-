/** Erkennung und Normalisierung der Nutzereingabe (Link, DOI, ISBN, arXiv). */

export type Detected =
  | { kind: 'url'; url: string; fetchUrl: string; host: string }
  | { kind: 'doi'; doi: string; url?: string }
  | { kind: 'isbn'; isbn: string }
  | { kind: 'arxiv'; id: string; url?: string }
  | { kind: 'googlebooks'; id: string; url: string };

/** `notice`: Hinweis an die Nutzer:in (z. B. "mehrere Links – erster verwendet"). */
export type DetectResult = ({ ok: true; notice?: string } & Detected) | { ok: false; error: string };

export const ERR_EMPTY = 'Bitte einen Link, eine DOI oder eine ISBN eingeben.';
export const ERR_GARBAGE = 'Das sieht nicht wie ein Link, eine DOI oder eine ISBN aus.';
export const ERR_TOO_LONG = 'Die Eingabe ist zu lang. Bitte nur den Link, die DOI oder die ISBN einfügen.';
export const ERR_SCHEME = 'Dieser Linktyp wird nicht unterstützt. Bitte einen normalen Weblink (http oder https) eingeben.';
export const ERR_PRIVATE = 'Dieser Link zeigt auf eine lokale oder private Adresse und kann nicht zitiert werden.';
export const ERR_ISBN = 'Die ISBN ist ungültig (die Prüfziffer stimmt nicht). Bitte die Eingabe kontrollieren.';

const MAX_INPUT = 4000;
const MAX_URL = 2048;

const TRACKING_EXACT = new Set([
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'msclkid', 'mc_cid', 'mc_eid', 'igshid', 'yclid', '_ga', '_gl',
  'at_medium', 'at_campaign', 'at_source', 'wt_mc', 'cmpid', 'mkt_tok', 'spm', 'si', 'twclid', 'ttclid',
  'li_fat_id', 'wbraid', 'gbraid', 'ocid', 'smid', 'smtyp', '__twitter_impression', 's_kwcid', 'ref_src',
  'ref_url', 'share', 'cid', 'campaign_id', 'trk', 'trkcampaign', 'sc_cid', 'rb_clickid', 'vero_id',
]);
const TRACKING_PREFIX = ['utm_', 'oly_', 'vero_', 'pk_', 'mtm_', 'hsa_', 'hss_', 'piwik_', 'matomo_'];

export function isTrackingParam(name: string): boolean {
  const n = name.toLowerCase();
  return TRACKING_EXACT.has(n) || TRACKING_PREFIX.some((p) => n.startsWith(p));
}

// ---------- ISBN ----------

export function isbn10Valid(d: string): boolean {
  if (!/^\d{9}[\dXx]$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const c = d[i];
    sum += (c === 'X' || c === 'x' ? 10 : parseInt(c, 10)) * (10 - i);
  }
  return sum % 11 === 0;
}

export function isbn13Valid(d: string): boolean {
  if (!/^\d{13}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += parseInt(d[i], 10) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10 === parseInt(d[12], 10);
}

export function isbn10to13(d: string): string {
  const core = '978' + d.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += parseInt(core[i], 10) * (i % 2 === 0 ? 1 : 3);
  return core + String((10 - (sum % 10)) % 10);
}

/** Gibt die normalisierte ISBN-13 zurück, "invalid" bei falscher Prüfziffer, null wenn es keine ISBN ist. */
export function parseIsbn(input: string): string | 'invalid' | null {
  const m = input.trim().match(/^(?:isbn(?:[-\s]?(?:10|13))?\s*[:.]?\s*)?([0-9][0-9\-\s‐-―]{8,20}[0-9Xx])$/i);
  if (!m) return null;
  const digits = m[1].replace(/[-\s‐-―]/g, '');
  const hadPrefix = /^isbn/i.test(input.trim());
  if (digits.length === 10) {
    if (isbn10Valid(digits)) return isbn10to13(digits.toUpperCase().replace(/X$/, 'X'));
    return hadPrefix || /[-\s]/.test(m[1]) ? 'invalid' : null;
  }
  if (digits.length === 13) {
    if (isbn13Valid(digits) && /^97[89]/.test(digits)) return digits;
    return hadPrefix || /[-\s]/.test(m[1]) || /^97[89]/.test(digits) ? 'invalid' : null;
  }
  return hadPrefix ? 'invalid' : null;
}

// ---------- DOI / arXiv ----------

const DOI_RE = /^10\.\d{4,9}\/\S+$/;

function cleanDoi(s: string): string | null {
  let d = s.trim();
  try {
    d = decodeURIComponent(d);
  } catch {
    /* unverändert */
  }
  d = stripWrapping(d).replace(/[:]+$/, '');
  return DOI_RE.test(d) ? d : null;
}

const ARXIV_NEW = /^(\d{4}\.\d{4,5})(?:v\d+)?$/;
const ARXIV_OLD = /^([a-z\-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?$/;

function cleanArxivId(s: string): string | null {
  const t = s.trim().replace(/\.pdf$/i, '');
  const m = t.match(ARXIV_NEW) || t.match(ARXIV_OLD);
  return m ? m[1] : null;
}

// ---------- URL ----------

/** Punycode-Decoder (RFC 3492), um IDN-Domains lesbar anzuzeigen. */
export function punycodeDecode(input: string): string {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  const out: number[] = [];
  let basic = input.lastIndexOf('-');
  if (basic < 0) basic = 0;
  for (let j = 0; j < basic; j++) out.push(input.charCodeAt(j));
  let i = 0, n = 128, bias = 72;
  const adapt = (delta: number, num: number, first: boolean) => {
    let k = 0;
    delta = first ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / num);
    for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
    return Math.floor(k + ((base - tMin + 1) * delta) / (delta + skew));
  };
  for (let idx = basic > 0 ? basic + 1 : 0; idx < input.length; ) {
    const oldi = i;
    for (let w = 1, k = base; ; k += base) {
      if (idx >= input.length) throw new Error('punycode');
      const c = input.charCodeAt(idx++);
      const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
      if (digit >= base) throw new Error('punycode');
      i += digit * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (digit < t) break;
      w *= base - t;
    }
    const len = out.length + 1;
    bias = adapt(i - oldi, len, oldi === 0);
    n += Math.floor(i / len);
    i %= len;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

export function hostToUnicode(host: string): string {
  return host
    .split('.')
    .map((l) => {
      if (!l.toLowerCase().startsWith('xn--')) return l;
      try {
        return punycodeDecode(l.slice(4));
      } catch {
        return l;
      }
    })
    .join('.');
}

function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.lan') || h.endsWith('.home.arpa') || h.endsWith('.intranet')) return true;
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [parseInt(v4[1], 10), parseInt(v4[2], 10)];
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0)
    );
  }
  if (h.includes(':')) {
    // IPv6: Loopback, unspecified, ULA, link-local, v4-mapped
    return h === '::1' || h === '::' || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || h.startsWith('::ffff:') || h.startsWith('64:ff9b');
  }
  return false;
}

function hasPlausibleTld(host: string): boolean {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) return true; // öffentliche IPs
  const labels = host.split('.');
  if (labels.length < 2) return false;
  const tld = labels[labels.length - 1];
  return /^[a-z]{2,}$/i.test(tld) || /^xn--[a-z0-9-]+$/i.test(tld);
}

function looksLikeBareHost(s: string): boolean {
  // "example.com/pfad", "www.srf.ch", "bücher.ch/x?y=1" – kein Whitespace, Punkt im Hostteil
  if (/\s/.test(s)) return false;
  const host = s.split(/[/?#]/)[0].replace(/:\d+$/, '');
  return /^[\p{L}\p{N}][\p{L}\p{N}.-]*\.[\p{L}]{2,}$/u.test(host) || /^\d+\.\d+\.\d+\.\d+$/.test(host);
}

export interface CleanUrl {
  url: string;
  fetchUrl: string;
  host: string;
}

/**
 * Entfernt Klammern/Satzzeichen, die beim Kopieren aus Fliesstext mitkommen ("(https://x.ch)." ).
 * Eine schliessende Klammer bleibt, wenn sie zu einer öffnenden im Link gehört
 * (Wikipedia: ".../Zürich_(Stadt)").
 */
function stripWrapping(input: string): string {
  let s = input.replace(/^[<"'(\[]+/, '');
  for (;;) {
    const last = s.slice(-1);
    if (!last || !'>"\'])].,;'.includes(last)) return s;
    if (last === ')') {
      const open = (s.match(/\(/g) ?? []).length;
      const close = (s.match(/\)/g) ?? []).length;
      if (close <= open) return s;
    }
    s = s.slice(0, -1);
  }
}

/** Nicht-ASCII-Buchstaben in Pfad/Query lesbar machen (%C3%BC -> ü); alles andere bleibt kodiert. Idempotent mit URL(). */
function prettifyUrl(href: string): string {
  const m = /^(https?:\/\/[^/?#]*)(.*)$/s.exec(href);
  if (!m) return href;
  const rest = m[2]!.replace(/(?:%[0-9A-Fa-f]{2})+/g, (seq) => {
    try {
      const dec = decodeURIComponent(seq);
      return /^[^\x00-\x7f]+$/.test(dec) && /^\p{L}+$/u.test(dec) ? dec : seq;
    } catch {
      return seq;
    }
  });
  return m[1] + rest;
}

/** Einheitliche Bereinigung einer Quellen-URL (Eingabe, Formular, Liste); ungültige Texte bleiben getrimmt. Idempotent. */
export function normalizeUrl(raw: string): string {
  const c = cleanUrl(raw);
  return c.ok ? c.value.url : raw.trim();
}

export function cleanUrl(raw: string): { ok: true; value: CleanUrl } | { ok: false; error: string } {
  let s = stripWrapping(raw.trim());
  if (!s) return { ok: false, error: ERR_EMPTY };
  if (/\s/.test(s)) return { ok: false, error: ERR_GARBAGE };
  const schemeMatch = s.match(/^([a-z][a-z0-9+.-]*):/i);
  if (schemeMatch && !/^https?:\/\//i.test(s)) {
    const sch = schemeMatch[1].toLowerCase();
    // "example.com:8080/x" hat kein Schema
    const looksHostPort = /^[^/:]+:\d+(\/|$|\?|#)/.test(s) && looksLikeBareHost(s);
    if (!looksHostPort) {
      if (['javascript', 'data', 'file', 'ftp', 'mailto', 'tel', 'blob', 'about', 'vbscript', 'chrome', 'ws', 'wss', 'view-source'].includes(sch) || /^[a-z]+:\/\//i.test(s)) {
        return { ok: false, error: ERR_SCHEME };
      }
      return { ok: false, error: ERR_GARBAGE };
    }
  }
  if (!/^https?:\/\//i.test(s)) {
    s = s.replace(/^\/\//, '');
    if (!looksLikeBareHost(s)) return { ok: false, error: ERR_GARBAGE };
    s = 'https://' + s;
  }
  if (s.length > MAX_URL) return { ok: false, error: ERR_TOO_LONG };
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return { ok: false, error: ERR_GARBAGE };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, error: ERR_SCHEME };
  if (u.username || u.password) {
    u.username = '';
    u.password = '';
  }
  const host = u.hostname.toLowerCase();
  if (!host || isPrivateHost(host)) return { ok: false, error: isPrivateHost(host) ? ERR_PRIVATE : ERR_GARBAGE };
  if (!hasPlausibleTld(host)) {
    return { ok: false, error: /^[a-z0-9-]+$/i.test(host) ? ERR_PRIVATE : ERR_GARBAGE };
  }
  // Tracking-Parameter entfernen
  const keep = new URLSearchParams();
  let changed = false;
  for (const [k, v] of u.searchParams) {
    if (isTrackingParam(k)) changed = true;
    else keep.append(k, v);
  }
  if (changed) {
    const q = keep.toString();
    u.search = q ? '?' + q : '';
  }
  // Fragment: Text-Fragmente und Tracking-Reste entfernen
  let frag = u.hash;
  if (frag.startsWith('#:~:') || /^#(?:utm_|fbclid|gclid)/i.test(frag) || frag === '#') frag = '';
  u.hash = frag;
  const url = prettifyUrl(u.href);
  const noFrag = new URL(u.href);
  if (!/^#[/!]/.test(frag)) noFrag.hash = '';
  return { ok: true, value: { url, fetchUrl: noFrag.href, host: host.replace(/^www\./, '') } };
}

/** Zeigt eine URL mit lesbarer (Unicode-)Domain, z. B. für die Anzeige. */
export function displayUrl(url: string): string {
  try {
    const u = new URL(url);
    const uni = hostToUnicode(u.hostname);
    return uni === u.hostname ? url : url.replace(u.hostname, uni);
  } catch {
    return url;
  }
}

/** Amazon-Produktlink mit ISBN-10 als ASIN (gedruckte Bücher) -> ISBN-13. */
function amazonIsbn(url: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url);
    if (!/(^|\.)amazon\.[a-z.]{2,6}$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN|product)\/(\d{9}[\dXx])(?:[/?]|$)/);
    if (m && isbn10Valid(m[1]!)) return isbn10to13(m[1]!.toUpperCase());
  } catch {
    /* keine URL */
  }
  return null;
}

/** Google-Books-Link (books.google.xx oder google.xx/books) -> Volume-ID. */
function googleBooksId(url: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url);
    const isGb = /^books\.google\.[a-z.]{2,6}$/i.test(u.hostname) || (/^(www\.)?google\.[a-z.]{2,6}$/i.test(u.hostname) && u.pathname.startsWith('/books'));
    const id = u.searchParams.get('id');
    return isGb && id && /^[\w-]{8,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function detectInput(raw: string): DetectResult {
  const r = detectOne(raw);
  if (r.ok || typeof raw !== 'string') return r;
  // Eingefügter Text mit Link(s) darin: ersten Link nehmen
  const urls = raw.match(/https?:\/\/[^\s<>"]+/gi);
  if (urls && /\s/.test(raw.trim())) {
    const first = detectOne(urls[0]!);
    if (first.ok) {
      const notice = urls.length > 1 ? 'Es wurden mehrere Links eingefügt – verwendet wurde der erste. Bitte jede Quelle einzeln erfassen.' : 'Aus dem eingefügten Text wurde der Link übernommen.';
      return { ...first, notice };
    }
  }
  return r;
}

function detectOne(raw: string): DetectResult {
  if (typeof raw !== 'string') return { ok: false, error: ERR_EMPTY };
  if (raw.length > MAX_INPUT) return { ok: false, error: ERR_TOO_LONG };
  const input = stripWrapping(raw.replace(/[​-‍﻿]/g, '').trim());
  if (!input) return { ok: false, error: ERR_EMPTY };

  // ISBN
  const isbn = parseIsbn(input);
  if (isbn === 'invalid') return { ok: false, error: ERR_ISBN };
  if (isbn) return { ok: true, kind: 'isbn', isbn };

  // arXiv mit Präfix oder bare ID
  let m = input.match(/^arxiv\s*:\s*(\S+)$/i);
  if (m) {
    const id = cleanArxivId(m[1]);
    if (id) return { ok: true, kind: 'arxiv', id };
  }
  const bare = cleanArxivId(input);
  if (bare && ARXIV_NEW.test(input.replace(/\.pdf$/i, ''))) return { ok: true, kind: 'arxiv', id: bare };

  // DOI: bare oder mit Präfix
  m = input.match(/^(?:doi\s*:?\s*)(10\.\S+)$/i);
  const bareDoi = cleanDoi(m ? m[1] : input);
  if (bareDoi) return { ok: true, kind: 'doi', doi: bareDoi };

  // doi.org-URLs und arxiv.org-URLs
  if (/^(?:https?:\/\/)?(?:dx\.)?doi\.org\//i.test(input)) {
    const rest = input.replace(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\//i, '').split('#')[0];
    const doi = cleanDoi(rest);
    if (doi) return { ok: true, kind: 'doi', doi };
    return { ok: false, error: 'Die DOI in diesem Link ist ungültig. Eine DOI beginnt mit „10." und enthält einen Schrägstrich.' };
  }
  const ax = input.match(/^(?:https?:\/\/)?(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\/(.+?)(?:[?#].*)?$/i);
  if (ax) {
    const id = cleanArxivId(ax[1].replace(/\/$/, ''));
    if (id) return { ok: true, kind: 'arxiv', id, url: `https://arxiv.org/abs/${id}` };
  }

  const amazon = amazonIsbn(input);
  if (amazon) return { ok: true, kind: 'isbn', isbn: amazon };
  const gb = googleBooksId(input);
  if (gb) return { ok: true, kind: 'googlebooks', id: gb, url: input };

  const c = cleanUrl(input);
  if (!c.ok) return { ok: false, error: c.error };
  return { ok: true, kind: 'url', url: c.value.url, fetchUrl: c.value.fetchUrl, host: c.value.host };
}
