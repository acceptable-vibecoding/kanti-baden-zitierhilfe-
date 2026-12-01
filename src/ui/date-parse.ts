/**
 * Nachsichtiges Parsen von Datumseingaben für das Formular (reine Funktion, kein DOM).
 *
 * Erkannt werden u. a.: "12.3.2024", "12.03.24", "12/3/2024", "2024-03-12", "12. März 2024",
 * "März 2024", "3.2024", "2024" sowie reine Ziffern ("12032024", "120324").
 * Teilangaben (nur Jahr / Monat und Jahr) sind erlaubt. Ergebnis ist immer ein Wert, nie eine Ausnahme.
 */
import type { DateParts } from '../types';

export type DatePrecision = 'day' | 'month' | 'year';

export type DateParse =
  | { status: 'empty' }
  | { status: 'ok'; parts: DateParts; precision: DatePrecision; normalized: string }
  | { status: 'error'; message: string };

export const MIN_YEAR = 1000;

const MONTHS: Record<string, number> = {
  januar: 1, jan: 1, jaen: 1, january: 1, janner: 1, jänner: 1, jän: 1,
  februar: 2, feb: 2, february: 2, febr: 2,
  märz: 3, maerz: 3, marz: 3, mär: 3, mrz: 3, mar: 3, march: 3, maer: 3,
  april: 4, apr: 4,
  mai: 5, may: 5,
  juni: 6, jun: 6, june: 6,
  juli: 7, jul: 7, july: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  oktober: 10, okt: 10, oct: 10, october: 10,
  november: 11, nov: 11,
  dezember: 12, dez: 12, dec: 12, december: 12,
};

export const MONTH_NAMES_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const pad = (n: number) => String(n).padStart(2, '0');

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Zweistellige Jahre: bis und mit aktuellem Jahr -> 20yy, sonst 19yy. */
export function expandYear(yy: number, now: Date): number {
  const cur = now.getFullYear() % 100;
  return yy <= cur ? 2000 + yy : 1900 + yy;
}

export function formatParts(p: DateParts): string {
  if (!p.year) return '';
  if (p.month && p.day) return `${pad(p.day)}.${pad(p.month)}.${p.year}`;
  if (p.month) return `${pad(p.month)}.${p.year}`;
  return String(p.year);
}

function err(message: string): DateParse {
  return { status: 'error', message };
}

function build(day: number | undefined, month: number | undefined, year: number, now: Date): DateParse {
  if (year < MIN_YEAR) return err(`Das Jahr ${year} ist nicht möglich. Bitte vierstellig eingeben, z. B. 2024.`);
  if (month !== undefined && (month < 1 || month > 12)) return err(`Einen Monat ${month} gibt es nicht (1 bis 12).`);
  if (day !== undefined && month !== undefined) {
    if (day < 1 || day > 31) return err(`Einen Tag ${day} gibt es nicht (1 bis 31).`);
    if (day > daysInMonth(year, month)) return err(`Den ${day}.${month}.${year} gibt es nicht: Der Monat hat nur ${daysInMonth(year, month)} Tage.`);
  }
  const cy = now.getFullYear();
  const cm = now.getMonth() + 1;
  const cd = now.getDate();
  const future = year > cy || (year === cy && month !== undefined && (month > cm || (month === cm && day !== undefined && day > cd)));
  if (future) return err('Dieses Datum liegt in der Zukunft. Bitte prüfen.');
  const parts: DateParts = { year };
  if (month !== undefined) parts.month = month;
  if (month !== undefined && day !== undefined) parts.day = day;
  const precision: DatePrecision = parts.day ? 'day' : parts.month ? 'month' : 'year';
  return { status: 'ok', parts, precision, normalized: formatParts(parts) };
}

function monthOf(word: string): number | undefined {
  const w = word.toLowerCase().replace(/\.$/, '');
  return MONTHS[w] ?? MONTHS[w.normalize('NFD').replace(/[̀-ͯ]/g, '')];
}

function yearOf(raw: string, now: Date): number | undefined {
  if (/^\d{4}$/.test(raw)) return parseInt(raw, 10);
  if (/^\d{2}$/.test(raw)) return expandYear(parseInt(raw, 10), now);
  return undefined;
}

const NOT_UNDERSTOOD = 'Das habe ich nicht als Datum verstanden. Beispiele: 12.03.2024, 03.2024 oder 2024.';

export function parseDateInput(input: string, now: Date = new Date()): DateParse {
  const s = input.replace(/\s+/g, ' ').trim().replace(/[.,;]+$/, '');
  if (!s) return { status: 'empty' };
  let m: RegExpMatchArray | null;

  // Reine Ziffern: 2024 | 120324 | 12032024
  if (/^\d+$/.test(s)) {
    if (s.length === 4) return build(undefined, undefined, parseInt(s, 10), now);
    if (s.length === 6) return build(parseInt(s.slice(0, 2), 10), parseInt(s.slice(2, 4), 10), expandYear(parseInt(s.slice(4), 10), now), now);
    if (s.length === 8) return build(parseInt(s.slice(0, 2), 10), parseInt(s.slice(2, 4), 10), parseInt(s.slice(4), 10), now);
    return err(NOT_UNDERSTOOD);
  }

  // ISO / Jahr zuerst: 2024-03-12, 2024/3/12, 2024.03.12, 2024-03 (auch mit Uhrzeit dahinter)
  if ((m = s.match(/^(\d{4})\s*[-/.]\s*(\d{1,2})(?:\s*[-/.]\s*(\d{1,2}))?(?:[T ].*)?$/))) {
    return build(m[3] ? parseInt(m[3], 10) : undefined, parseInt(m[2]!, 10), parseInt(m[1]!, 10), now);
  }

  // Tag.Monat.Jahr: 12.3.2024, 12.03.24, 12/3/2024, 12-3-2024
  if ((m = s.match(/^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{2}|\d{4})$/))) {
    return build(parseInt(m[1]!, 10), parseInt(m[2]!, 10), yearOf(m[3]!, now)!, now);
  }
  if (/^\d{1,2}\s*[./-]\s*\d{1,2}\s*[./-]\s*\d{3}$|^\d{1,2}\s*[./-]\s*\d{1,2}\s*[./-]\s*\d{5,}$/.test(s)) {
    return err('Das Jahr bitte zwei- oder vierstellig eingeben, z. B. 24 oder 2024.');
  }

  // Monat.Jahr: 3.2024, 03/2024
  if ((m = s.match(/^(\d{1,2})\s*[./-]\s*(\d{4})$/))) {
    return build(undefined, parseInt(m[1]!, 10), parseInt(m[2]!, 10), now);
  }

  // Tag. Monatsname Jahr: "12. März 2024", "12 Mar 24", "12.März.2024"
  if ((m = s.match(/^(\d{1,2})\.?\s*([A-Za-zÄÖÜäöü]{3,10})\.?,?\s*(\d{2}|\d{4})$/))) {
    const mo = monthOf(m[2]!);
    if (mo) return build(parseInt(m[1]!, 10), mo, yearOf(m[3]!, now)!, now);
    return err(`«${m[2]}» kenne ich nicht als Monat. Beispiel: 12. März 2024.`);
  }

  // Monatsname Jahr: "März 2024", "Mrz. 24"
  if ((m = s.match(/^([A-Za-zÄÖÜäöü]{3,10})\.?,?\s*(\d{2}|\d{4})$/))) {
    const mo = monthOf(m[1]!);
    if (mo) return build(undefined, mo, yearOf(m[2]!, now)!, now);
    return err(`«${m[1]}» kenne ich nicht als Monat. Beispiel: März 2024.`);
  }

  // Englisch: "March 12, 2024"
  if ((m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/))) {
    const mo = monthOf(m[1]!);
    if (mo) return build(parseInt(m[2]!, 10), mo, parseInt(m[3]!, 10), now);
  }

  // Tag und Monat ohne Jahr
  if (/^\d{1,2}\s*[./-]\s*\d{1,2}$/.test(s) || /^\d{1,2}\.?\s*[A-Za-zÄÖÜäöü]{3,10}\.?$/.test(s)) {
    return err('Es fehlt das Jahr, z. B. 12.03.2024.');
  }

  return err(NOT_UNDERSTOOD);
}
