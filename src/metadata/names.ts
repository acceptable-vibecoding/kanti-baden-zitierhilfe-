import type { Person } from '../types';
import { cleanText } from './util';

export interface NameCtx {
  /** Name der Website (z. B. "SRF News"): Autor mit gleichem Namen wird als Organisation markiert. */
  siteName?: string;
  /** Domain (z. B. "srf.ch"). */
  domain?: string;
}

const PARTICLES = new Set([
  'von', 'vom', 'van', 'zu', 'zur', 'zum', 'de', 'der', 'den', 'dem', 'del', 'della', 'di', 'da', 'du',
  'dos', 'das', 'le', 'la', 'el', 'al', 'bin', 'ben', 'ibn', 'ter', 'ten', 'te', 'af', 'av', 'op', 'het',
]);

const TITLES = new Set([
  'dr', 'prof', 'med', 'phil', 'iur', 'rer', 'nat', 'pol', 'oec', 'techn', 'dipl', 'lic', 'phd', 'msc',
  'bsc', 'mba', 'herr', 'frau', 'mr', 'mrs', 'ms', 'sir', 'pd', 'h.c', 'mult', 'mag', 'ing', 'dent', 'vet',
]);
const TITLES_DOT_ONLY = new Set(['ma', 'ba', 'md', 'sc', 'eth', 'univ', 'em', 'fh', 'hons']);

function isTitleToken(tok: string): boolean {
  const low = tok.toLowerCase().replace(/[,]+$/, '');
  const stripped = low.replace(/\.$/, '');
  if (TITLES.has(stripped)) return true;
  return low.endsWith('.') && TITLES_DOT_ONLY.has(stripped);
}

const ORG_WORDS =
  /\b(bundesamt|bundesrat|bundesverwaltung|amt|redaktion|redaction|news|nachrichten|team|agentur|agency|verlag|institut|institute|universit\w*|hochschule|departement|kanton|stadt|gemeinde|stiftung|foundation|verein|gesellschaft|zeitung|magazin|magazine|press|staff|desk|wire|reuters|keystone|kommission|ministerium|ministry|parlament|museum|bibliothek|library|schweizerische?[rn]?|swiss|eidgenossenschaft|organisation|organization|association|verband|konferenz|rat|bank|partei|union|medien|media|studio|online|radio|fernsehen|television|tv|group|gruppe|center|centre|zentrum|labor|lab|council|committee|ausschuss|behörde|polizei|armee|redaktor|korrespondenten)\b/i;
const ORG_CASE =
  /(^|\s)(AG|GmbH|SA|Sàrl|Inc\.?|Ltd\.?|LLC|Corp\.?|Co\.|e\.V\.|SRG|SDA|SRF|RTS|RSI|AFP|AP|BBC|CNN|ETH|EPFL|UNO|WHO|NZZ|NATO|EU|UN|ARD|ZDF|ORF|DPA|dpa|APA|SDA-ATS|ATS|NDR|WDR|BR|MDR|SWR)(\s|$)/;
const FUNCTION_WORDS = /\s(für|of|the|et|pour|per|und die|de la)\s/i;

const JUNK_EXACT =
  /^(admin|administrator|author|autor|autorin|unknown|unbekannt|anonymous|anonym|n\/a|none|null|undefined|staff|webmaster|user|guest|editor|editorial|redakteur|-|–|\?)$/i;

export function isJunkAuthor(raw: string): boolean {
  const s = raw.trim();
  if (s.length < 2 || s.length > 100) return true;
  if (/https?:|\/\/|www\.|\.(com|ch|de|org|net)\/|facebook\.com|twitter\.com|instagram\.com|linkedin\.com/i.test(s)) return true;
  if (s.startsWith('@') || s.includes('@') || /[<>{}[\]]/.test(s)) return true;
  if (JUNK_EXACT.test(s)) return true;
  if (!/\p{L}/u.test(s)) return true;
  if (/^\p{Ll}+(?:\/\p{Ll}+)*$/u.test(s)) return true; // Kürzel wie "wilh" oder "agenturen/srf/schh"
  if ((s.match(/\d/g) ?? []).length > 3) return true;
  // Ganze Sätze (Autor-Biografien u. Ä.) sind keine Namen
  if (s.split(/\s+/).length > 7 || /\s(?:is|are|was|ist|sind|wurde|has|hat)\s/i.test(s)) return true;
  return false;
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');

function matchesSite(name: string, ctx?: NameCtx): boolean {
  if (!ctx) return false;
  const n = norm(name);
  if (!n) return false;
  const cands = [ctx.siteName, ctx.domain?.split('.')[0]].filter(Boolean).map((x) => norm(x as string));
  return cands.some((c) => c === n || c === n + 'news' || n === c + 'news' || n === c + 'redaktion');
}

export function looksLikeOrganization(name: string, ctx?: NameCtx): boolean {
  const s = name.trim();
  if (matchesSite(s, ctx)) return true;
  if (ORG_CASE.test(s) || ORG_WORDS.test(s) || FUNCTION_WORDS.test(s)) return true;
  if (/^[A-ZÄÖÜ0-9][A-ZÄÖÜ0-9.&-]{1,9}$/.test(s) && s.length >= 2 && !/\s/.test(s)) return true; // Akronym
  return false;
}

function titleCaseIfShouting(s: string): string {
  if (s.length > 3 && s === s.toUpperCase() && s !== s.toLowerCase()) {
    return s
      .toLowerCase()
      .replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
  }
  return s;
}

function stripTitles(tokens: string[]): string[] {
  let t = tokens.filter((x) => x.length);
  while (t.length > 1 && isTitleToken(t[0])) t = t.slice(1);
  while (t.length > 1 && isTitleToken(t[t.length - 1])) t = t.slice(0, -1);
  // Titel mitten drin (z. B. "Max Dr. Muster") kommen praktisch nicht vor.
  return t;
}

function splitFamilyGiven(tokens: string[]): Person {
  if (tokens.length === 1) return { family: tokens[0] };
  // Familienname = letztes Token + vorangehende Partikel (von, van der, de la ...)
  let i = tokens.length - 1;
  while (i > 1 && PARTICLES.has(tokens[i - 1].toLowerCase())) i--;
  // "von der Leyen" ohne Vornamen
  if (i === 1 && PARTICLES.has(tokens[0].toLowerCase()) && tokens.length >= 2) {
    return { family: tokens.join(' ') };
  }
  const given = tokens.slice(0, i).join(' ');
  const family = tokens.slice(i).join(' ');
  return given ? { family, given } : { family };
}

function cleanPrefixSuffix(input: string): string {
  let s = cleanText(input);
  s = s.replace(/^(by|par|text|autor(?:in)?|autoren|verfasst von|written by|story by|words by|von:|reported by)\s*[:\-]?\s+/i, '');
  s = s.replace(/^(autor(?:in)?|text)\s*:\s*/i, '');
  // "Von Ursula Meier" -> "Ursula Meier", aber "Von der Leyen" bleibt
  const mv = s.match(/^von\s+(\S+)\s+(.+)$/i);
  if (mv && /^[A-ZÄÖÜ]/.test(mv[1]) && !PARTICLES.has(mv[1].toLowerCase())) s = `${mv[1]} ${mv[2]}`;
  s = s.replace(/\s*\([^)]*\)\s*/g, ' ');
  s = s.split(/\s+[|•·]\s+/)[0];
  s = s.replace(/,\s*(redaktor(in)?|korrespondent(in)?|journalist(in)?|reporter(in)?|editor|correspondent|autor(in)?|fotograf(in)?|chefredaktor(in)?)\b.*$/i, '');
  s = s.replace(/\bDipl\.-?\s?Ing\.?/gi, '');
  return s.replace(/\s+/g, ' ').trim().replace(/[,;:\-–]+$/, '').trim();
}

/** Parst genau einen Namen. */
export function parsePerson(raw: string, ctx?: NameCtx): Person | null {
  const s = cleanPrefixSuffix(raw);
  if (!s) return null;
  if (s.length >= 2 && matchesSite(s, ctx)) {
    // Kürzel wie "srf" -> offizieller Seitenname, sonst Schreibweise belassen
    const family = s === s.toLowerCase() && ctx?.siteName && norm(ctx.siteName) !== norm(s) ? ctx.siteName : s;
    return { family, isOrganization: true };
  }
  if (isJunkAuthor(s)) return null;
  if (looksLikeOrganization(s, ctx)) {
    return { family: s, isOrganization: true };
  }
  // Invertiert: "Muster, Max" / "von der Leyen, Ursula" / "Smith, J. K."
  if (s.includes(',')) {
    const parts = s.split(',').map((x) => x.trim()).filter(Boolean);
    if (parts.length === 2) {
      const before = parts[0].split(/\s+/);
      const inverted = before.length === 1 || PARTICLES.has(before[0].toLowerCase());
      if (inverted) {
        const family = titleCaseIfShouting(before.join(' '));
        const givenTokens = stripTitles(parts[1].split(/\s+/)).filter((t) => !/^(jr|sr|ii|iii)\.?$/i.test(t));
        const given = titleCaseIfShouting(givenTokens.join(' '));
        return given ? { family, given } : { family };
      }
    }
    // Sonst: nur ersten Teil nehmen (z. B. "Max Muster, Zürich")
    return parsePerson(parts[0], ctx);
  }
  const tokens = stripTitles(titleCaseIfShouting(s).split(/\s+/)).filter((t) => !/^(jr|sr)\.?$/i.test(t));
  if (!tokens.length) return null;
  return splitFamilyGiven(tokens);
}

/** Teilt eine Autorenzeile in einzelne Namen ("A und B", "A, B & C", "A; B"). */
export function splitNames(raw: string): string[] {
  const s = cleanText(raw);
  if (!s) return [];
  if (s.includes(';')) return s.split(';').map((x) => x.trim()).filter(Boolean);
  // "Philippe Revaz / RTS": Schrägstrich mit Leerzeichen trennt Namen und Agenturkürzel
  if (/\s\/\s/.test(s)) return s.split(/\s+\/\s+/).map((x) => x.trim()).filter(Boolean);
  let parts = s.split(/\s+(?:und|and|&|\+|sowie|et)\s+|\s*&amp;\s*/i).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    if (!p.includes(',')) {
      out.push(p);
      continue;
    }
    const sub = p.split(',').map((x) => x.trim()).filter(Boolean);
    if (sub.length === 2) {
      const b = sub[0].split(/\s+/);
      const invertedLike = b.length === 1 || PARTICLES.has(b[0].toLowerCase());
      const a = sub[1].split(/\s+/);
      // "Muster, Max" bleibt ein Name; "Max Muster, Anna Beispiel" sind zwei.
      if (invertedLike && a.length <= 3 && !/^(redaktor|korrespondent|journalist|reporter|editor)/i.test(sub[1])) out.push(p);
      else if (/^(redaktor|korrespondent|journalist|reporter|editor|correspondent)/i.test(sub[1])) out.push(sub[0]);
      else out.push(...sub);
    } else if (sub.every((x) => !/\s/.test(x)) && sub.length % 2 === 0) {
      for (let i = 0; i < sub.length; i += 2) out.push(`${sub[i]}, ${sub[i + 1]}`);
    } else {
      out.push(...sub);
    }
  }
  parts = out;
  return parts;
}

/**
 * Parst Autoren aus einem String oder einer Liste. Bei Listen gilt jeder Eintrag als ein
 * Name (z. B. mehrere citation_author-Tags), ausser er enthält "und"/"&"/";".
 */
export function parseAuthors(raw: string | string[] | undefined | null, ctx?: NameCtx): Person[] {
  if (raw == null) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  const out: Person[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const segs = Array.isArray(raw) && !/\s(?:und|and|&)\s|;|\s\/\s/i.test(item) ? [item] : splitNames(item);
    for (const seg of segs) {
      const p = parsePerson(seg, ctx);
      if (!p) continue;
      const key = norm(`${p.family}|${p.given ?? ''}`);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }
  }
  // Agenturkürzel (RTS, SDA, AP ...) neben einer echten Person sind keine Autoren
  if (out.some((p) => !p.isOrganization)) {
    const persons = out.filter((p) => !(p.isOrganization && /^[A-ZÄÖÜ0-9.&-]{2,6}$/.test(p.family)));
    return persons;
  }
  return out;
}
