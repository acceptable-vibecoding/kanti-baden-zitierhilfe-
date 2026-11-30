import type { DateParts, Person } from '../types';

/** Whitespace-Müll entfernen: Mehrfach-Leerzeichen, NBSP, Zero-Width, Zeilenumbrüche. */
export function clean(s: string | undefined | null): string {
  if (!s) return '';
  return s
    .replace(/[​-‍⁠﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const pad = (n: number) => String(n).padStart(2, '0');

/** TT.MM.JJJJ; bei Teildaten MM.JJJJ bzw. JJJJ; sonst null. */
export function formatDate(d: DateParts | undefined | null): string | null {
  if (!d || !d.year) return null;
  const y = String(d.year);
  if (d.month && d.day) return `${pad(d.day)}.${pad(d.month)}.${y}`;
  if (d.month) return `${pad(d.month)}.${y}`;
  return y;
}

export function formatAccessed(d: { year: number; month: number; day: number }): string {
  return `${pad(d.day)}.${pad(d.month)}.${d.year}`;
}

// ---------------------------------------------------------------- Personen

function personFull(p: Person): string {
  const family = clean(p.family);
  const given = clean(p.given);
  if (!family) return given;
  if (p.isOrganization || !given) return family;
  return `${family}, ${given}`;
}

/** "Nachname, Vorname/Nachname, Vorname" (Organisationen unverändert). */
export function formatPersons(list: Person[] | undefined): string {
  return (list ?? []).map(personFull).filter(Boolean).join('/');
}

/** Nur Nachnamen: "Kulke/Rothermund". */
export function formatFamilyNames(list: Person[] | undefined): string {
  return (list ?? [])
    .map((p) => clean(p.family) || clean(p.given))
    .filter(Boolean)
    .join('/');
}

export function hasPersons(list: Person[] | undefined): boolean {
  return (list ?? []).some((p) => clean(p.family) || clean(p.given));
}

// ------------------------------------------------------------ Interpunktion

const SOFT_END = /[?!…]$/;

/**
 * Titelteil mit Trennzeichen verbinden, ohne Interpunktion zu verdoppeln.
 * sep: '.' (Titel. Untertitel) oder ',' (Titel, in: ...).
 * - Endet prev auf ? ! … : bei '.' kein zusätzlicher Punkt ("Wer? Untertitel"), bei ',' bleibt das Komma.
 * - Endet prev auf '.': bei ',' wird der Punkt entfernt, bei '.' nicht verdoppelt.
 * - Endet prev auf : ; , -: wird entfernt.
 */
export function joinTitle(prev: string, sep: '.' | ',' | ':' , next: string): string {
  let p = clean(prev).replace(/[:;,\-–—\s]+$/, '');
  if (!next) return p;
  // Titel auf ? ! … : Komma bleibt ("Wer bin ich?, in: ..."), aber kein "." danach
  if (SOFT_END.test(p)) return sep === '.' ? `${p} ${next}` : `${p}${sep} ${next}`;
  if (p.endsWith('.')) {
    if (sep === ',') p = p.slice(0, -1);
    else return `${p} ${next}`;
  }
  return `${p}${sep} ${next}`;
}

/** "Titel" oder "Titel. Untertitel" */
export function titleWithSubtitle(title?: string, subtitle?: string): string {
  const t = clean(title);
  const s = clean(subtitle);
  if (!t) return s;
  if (!s) return t;
  return joinTitle(t, '.', s);
}

/** Eintrag abschliessen: trimmen, Spaces kollabieren, genau ein Schlusspunkt. */
export function finish(s: string): string {
  let t = clean(s).replace(/[\s,;:]+$/, '');
  if (!t) return '';
  // "?." / "!." / "…." -> "?" / "!" / "…"
  t = t.replace(/([?!…])\.+$/, '$1');
  // ".." (nicht "...") -> "."
  t = t.replace(/(?<!\.)\.{2}$/, '.');
  if (/[.?!…]$/.test(t)) return t;
  return `${t}.`;
}

// ------------------------------------------------------------------ Seiten

const SECTION_WORD = /^(abs|absatz|abschn|abschnitt|kap|kapitel|art|artikel|spalte|sp|ziff|rz|randziffer|min|minute|minuten)\b/i;

/**
 * Seitenangabe normalisieren:
 *  "24" -> "S. 24"; "S. 24 - 26", "24–26", "pp. 24-26" -> "S. 24-26";
 *  "24 f" -> "S. 24f."; "24 ff" -> "S. 24ff."; "24-24" -> "S. 24";
 *  "Abs. 2" / "Kapitel 3" bleiben ohne "S.". Leer -> ''.
 */
export function formatPages(raw: string | undefined | null): string {
  let s = clean(raw);
  if (!s) return '';
  if (SECTION_WORD.test(s)) return s.replace(/[.,;]+$/, '').replace(/^abs\b\.?/i, 'Abs.').replace(/^kap\b\.?/i, 'Kap.');
  s = s.replace(/^(?:S\.?|Seiten?|pp?\.|pages?)\s*/i, '');
  s = s.replace(/\s*[-–—−]\s*/g, '-');
  s = s.replace(/(\d)\s*(ff?)\.?$/i, (_m, d: string, f: string) => `${d}${f.toLowerCase()}.`);
  const range = /^(\d+)-(\d+)$/.exec(s);
  if (range && range[1] === range[2]) s = range[1]!;
  s = s.replace(/[,;]+$/, '');
  return `S. ${s}`;
}

// ----------------------------------------------------------------- Auflage

/** Auflage nur ab der 2.: "2" / "2. Auflage" / "2nd ed." -> "2. Auflage"; sonst ''. */
export function formatEdition(edition?: string): string {
  const m = /(\d+)/.exec(clean(edition));
  if (!m) return '';
  const n = parseInt(m[1]!, 10);
  return n >= 2 ? `${n}. Auflage` : '';
}

// --------------------------------------------------------------------- DOI

export function normalizeDoi(doi?: string): string {
  return clean(doi)
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '');
}

/** Zitat-Anführungszeichen vom Rand entfernen. */
export function stripQuotes(s: string): string {
  return clean(s).replace(/^[«»"„“‚'‹]+/, '').replace(/[«»"“”‘'›]+$/, '').trim();
}
