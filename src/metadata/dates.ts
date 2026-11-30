import type { DateParts } from '../types';

const MONTHS: Record<string, number> = {
  januar: 1, jänner: 1, jan: 1, january: 1,
  februar: 2, feb: 2, february: 2, febr: 2,
  märz: 3, maerz: 3, mär: 3, mrz: 3, march: 3, mar: 3,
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

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function build(y: number, m?: number, d?: number, now?: Date): DateParts | undefined {
  if (!Number.isInteger(y) || y < 1400) return undefined;
  if (m !== undefined && (m < 1 || m > 12)) return undefined;
  if (m !== undefined && d !== undefined && (d < 1 || d > daysInMonth(y, m))) return undefined;
  if (m === undefined && d !== undefined) return undefined;
  const n = now ?? new Date();
  const ty = n.getFullYear(), tm = n.getMonth() + 1, td = n.getDate();
  if (y > ty) return undefined;
  if (y === ty && m !== undefined && m > tm) return undefined;
  if (y === ty && m === tm && d !== undefined && d > td) return undefined;
  const out: DateParts = { year: y };
  if (m !== undefined) out.month = m;
  if (d !== undefined) out.day = d;
  return out;
}

const num = (s: string) => parseInt(s, 10);

const ZURICH = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Kalenderdatum eines Zeitpunkts in Europe/Zurich. */
export function zurichParts(ms: number): { year: number; month: number; day: number } | undefined {
  if (!Number.isFinite(ms)) return undefined;
  const parts = ZURICH.formatToParts(new Date(ms));
  const g = (t: string) => num(parts.find((p) => p.type === t)?.value ?? '');
  const y = g('year'), m = g('month'), d = g('day');
  return y && m && d ? { year: y, month: m, day: d } : undefined;
}

/** Zeitstempel mit Zeitzone (Z / +01:00 / GMT) -> Datum in Zürich; sonst undefined. */
function zonedTimestamp(s: string): { year: number; month: number; day: number } | undefined {
  const iso = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?\s*(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(s);
  const rfc = /^[A-Za-z]{3},?\s+\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}\s+\d{2}:\d{2}(?::\d{2})?\s+(?:GMT|UTC|UT|Z|[+-]\d{4})$/i.test(s);
  if (!iso && !rfc) return undefined;
  return zurichParts(Date.parse(iso ? s.replace(' ', 'T').replace(',', '.') : s));
}

/**
 * Parst Datumsangaben (ISO, RFC 2822, deutsch "12. März 2024", "12.03.2024", englisch).
 * Gibt undefined zurück bei unmöglichen oder zukünftigen Daten.
 */
export function parseDate(input: unknown, now: Date = new Date()): DateParts | undefined {
  if (input == null) return undefined;
  const s = String(input).trim();
  if (!s || s.length > 120) return undefined;
  let m: RegExpMatchArray | null;

  const z = zonedTimestamp(s);
  if (z) return build(z.year, z.month, z.day, now);

  // ISO 8601: 2024-03-12, 2024-03-12T10:00:00+01:00, 2024-03, 2024/03/12
  if ((m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/))) {
    return build(num(m[1]), num(m[2]), num(m[3]), now);
  }
  if ((m = s.match(/^(\d{4})-(\d{2})$/))) return build(num(m[1]), num(m[2]), undefined, now);
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})(?:T.*)?$/))) return build(num(m[1]), num(m[2]), num(m[3]), now);
  if ((m = s.match(/^(\d{4})$/))) return build(num(m[1]), undefined, undefined, now);

  // Deutsch numerisch: 12.03.2024 (auch mit Uhrzeit dahinter)
  if ((m = s.match(/(?:^|[^\d])(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})(?!\d)/))) {
    return build(num(m[3]), num(m[2]), num(m[1]), now);
  }

  // Tag Monatsname Jahr: "12. März 2024", "Tue, 12 Mar 2024 10:00:00 GMT"
  if ((m = s.match(/(?:^|[^\d])(\d{1,2})\.?\s+([A-Za-zäöüÄÖÜ]{3,10})\.?,?\s+(\d{4})(?!\d)/))) {
    const mo = MONTHS[m[2].toLowerCase()];
    if (mo) return build(num(m[3]), mo, num(m[1]), now);
  }

  // Monatsname Tag, Jahr: "March 12, 2024", "Mar 12th 2024"
  if ((m = s.match(/([A-Za-zäöüÄÖÜ]{3,10})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/))) {
    const mo = MONTHS[m[1].toLowerCase()];
    if (mo) return build(num(m[3]), mo, num(m[2]), now);
  }

  // Monatsname Jahr: "März 2024"
  if ((m = s.match(/^([A-Za-zäöüÄÖÜ]{3,10})\.?,?\s+(\d{4})$/))) {
    const mo = MONTHS[m[1].toLowerCase()];
    if (mo) return build(num(m[2]), mo, undefined, now);
  }

  return undefined;
}

/** Erste gültige Datumsangabe aus mehreren Kandidaten. */
export function firstDate(cands: (unknown | undefined)[], now: Date): DateParts | undefined {
  for (const c of cands) {
    const d = parseDate(c, now);
    if (d) return d;
  }
  return undefined;
}

/** ISO-8601-Dauer (PT3M33S, PT1H2M3S) -> "3:33" bzw. "1:02:03". */
export function parseIsoDuration(s: string | undefined): string | undefined {
  if (!s) return undefined;
  const m = s.trim().match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (!m) return undefined;
  const d = num(m[1] ?? '0'), h = num(m[2] ?? '0') + d * 24, mi = num(m[3] ?? '0'), se = Math.round(parseFloat(m[4] ?? '0'));
  if (!h && !mi && !se) return undefined;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(mi)}:${pad(se)}` : `${mi}:${pad(se)}`;
}
