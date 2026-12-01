/**
 * Personen-Eingabe: ein Feld "Name" pro Person (Reine Funktionen, kein DOM).
 * Nutzt den vorhandenen Namens-Parser aus src/metadata/names.ts.
 */
import type { Person } from '../types';
import { looksLikeOrganization, parsePerson, splitNames } from '../metadata/names';

/** Zerlegt EINE Eingabezeile in eine Person (nie null: unbrauchbarer Text wird zum Nachnamen). */
export function parsePersonInput(raw: string): Person | null {
  const t = raw.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const p = parsePerson(t);
  if (p) return p;
  return { family: t };
}

/**
 * Teilt eingefügten Text in mehrere Personen: eine Person pro Zeile sowie
 * "A, B und C", "A & B", "A; B". Organisationen ("Müller & Söhne AG") bleiben unzerteilt.
 */
export function splitPersonInput(raw: string): Person[] {
  const out: Person[] = [];
  const seen = new Set<string>();
  const lines = raw.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-–•*]|\d+[.)])\s+/, '').trim()).filter(Boolean);
  for (const line of lines) {
    const pieces = looksLikeOrganization(line) ? [line] : splitNames(line);
    for (const piece of pieces) {
      const p = parsePersonInput(piece);
      if (!p || !p.family) continue;
      const key = `${p.family}|${p.given ?? ''}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

/** Text für das Namensfeld aus einer Person ("Muster, Max" bzw. Organisationsname). */
export function personToInput(p: Person): string {
  if (p.isOrganization || !p.given) return p.family;
  return `${p.family}, ${p.given}`;
}

/** Wie die Eingabe verstanden wurde, z. B. "Nachname: Muster · Vorname: Max". */
export function describePerson(p: Person | null): string {
  if (!p || !p.family) return '';
  if (p.isOrganization) return `Organisation: ${p.family}`;
  return `Nachname: ${p.family} · Vorname: ${p.given || '–'}`;
}
