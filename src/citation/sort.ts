import type { CitationOutput } from './types';

const collator = new Intl.Collator('de-CH', { sensitivity: 'base', numeric: true, ignorePunctuation: true });
const tie = new Intl.Collator('de-CH', { sensitivity: 'variant', numeric: true });

/** Sortierschlüssel: führende Anführungszeichen/Klammern/Abb.-Präfix weg. */
function key(s: string): string {
  return s.replace(/^[^\p{L}\p{N}]+/u, '');
}

/**
 * Alphabetische Sortierung für das Quellenverzeichnis (de-CH, Gross/Klein und Akzente
 * ignoriert: "Öztürk" steht bei O). Nimmt Strings, CitationOutput oder beliebige Objekte
 * mit Selector. Gibt eine neue Liste zurück.
 */
export function sortEntries<T extends string | CitationOutput>(entries: readonly T[]): T[];
export function sortEntries<T>(entries: readonly T[], getText: (e: T) => string): T[];
export function sortEntries<T>(entries: readonly T[], getText?: (e: T) => string): T[] {
  const text = (e: T): string =>
    getText ? getText(e) : typeof e === 'string' ? e : ((e as unknown as CitationOutput).text ?? '');
  return [...entries].sort((a, b) => {
    const ta = text(a);
    const tb = text(b);
    return collator.compare(key(ta), key(tb)) || tie.compare(ta, tb);
  });
}
