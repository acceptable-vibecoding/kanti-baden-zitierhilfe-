import { clean } from './util';

/** Artikel, Präpositionen, Konjunktionen, Pronomen, Hilfsverben (de) und gängige en Stoppwörter. */
const STOP = new Set(
  (
    // Deutsch
    'der die das den dem des ein eine einer einem einen eines kein keine keiner keinem keinen ' +
    'und oder aber doch sondern denn sowie als wie wenn weil dass ob ' +
    'in im ins an am auf aus bei beim mit nach von vom vor zu zum zur zur über unter um für fürs gegen ohne durch bis ab seit zwischen neben hinter ' +
    'ist sind war waren wird werden wurde wurden sein hat haben hatte hatten kann können muss müssen soll sollen will wollen darf dürfen ' +
    'es er sie wir ihr ich du man sich uns euch ihm ihn ihnen ' +
    'mein meine meiner meinem meinen meines dein deine deiner deinem deinen sein seine seiner seinem seinen ihre ihrer ihrem ihren unser unsere unserer unserem unseren ' +
    'dieser diese dieses diesem diesen jener jene jenes welche welcher welches was wer wo wann warum wieso wie ' +
    'nicht auch nur noch schon immer wieder mehr sehr so dann hier dort da ' +
    'hi hallo ' +
    // English
    'the a an and or but nor of in on at to for from by with without about against between into through during before after above below up down out off over under ' +
    'is are was were be been being am do does did have has had will would shall should can could may might must ' +
    'i you he she it we they me him her us them my your his its our their this that these those ' +
    "i'm i've i'll i'd it's that's there's don't isn't aren't you're we're they're he's she's " +
    'not no yes as if than then so too very how what when where who why which'
  ).split(/\s+/),
);

function normalize(tok: string): string {
  return tok.toLowerCase().replace(/[’‘`´]/g, "'");
}

/**
 * Vorschlag für das "prägnante Wort aus dem Titel" (Kurzbeleg).
 * Heuristik: erstes Wort, das kein Stoppwort ist und Buchstaben enthält;
 * bevorzugt gross geschriebene Wörter (deutsche Substantive, Akronyme wie "KI").
 * Bindestrich-Komposita ("Cowboy-Kitsch") bleiben ganz. Es ist nur ein Vorschlag.
 */
export function suggestKeyword(
  title: string | undefined | null,
  authors?: ReadonlyArray<{ family?: string; given?: string }> | null,
): string {
  // Namen der Autoren (z.B. Kanal "Rick Astley" im Titel "Rick Astley - Never Gonna …") sind kein prägnantes Titelwort.
  const authorWords = new Set<string>();
  for (const a of authors ?? []) {
    for (const part of `${a.family ?? ''} ${a.given ?? ''}`.split(/[\s,.]+/)) if (part) authorWords.add(normalize(part));
  }
  const t = clean(title)
    // Social-Media-Kurzform «…» und Anführungszeichen ignorieren
    .replace(/[«»„“”"]/g, ' ')
    .replace(/…/g, ' … ');
  const raw = t.split(/[\s,;:!?()\[\]{}\/]+/).filter(Boolean);
  const cands: string[] = [];
  const skipped = new Set<string>();
  for (const r of raw) {
    // Rand-Satzzeichen entfernen, innere (Bindestrich, Apostroph) behalten
    const tok = r.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (!tok || !/\p{L}/u.test(tok)) continue;
    // "Marvel…and" -> zwei Tokens
    for (const part of tok.split('…')) {
      const w = part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (!w || !/\p{L}/u.test(w)) continue;
      if (STOP.has(normalize(w))) continue;
      cands.push(w);
      if (authorWords.has(normalize(w))) skipped.add(w);
    }
  }
  if (cands.length === 0) {
    const first = raw[0]?.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    return first ?? '';
  }
  const preferred = cands.filter((w) => !skipped.has(w));
  if (preferred.length) cands.splice(0, cands.length, ...preferred);
  const capital = cands.find((w) => /^\p{Lu}/u.test(w) || /^\d/.test(w));
  return capital ?? cands[0]!;
}
