/**
 * QA-Lauf mit vielen realistischen (und absichtlich kaputten) Eingaben gegen die echten Dienste.
 *   NODE_USE_ENV_PROXY=1 npx tsx scripts/live-qa.ts [--md]
 * Gibt pro Eingabe Typ, Quellenverzeichnis-Eintrag, Fussnote und Hinweise aus.
 */
import { Window } from 'happy-dom';
import { formatEntry, formatFootnote, toCitationType } from '../src/citation';
import { resolveSource } from '../src/metadata';

(globalThis as any).DOMParser = new Window().DOMParser;

const INPUTS: string[] = [
  // News (aktuelle Artikel von den Rubrikseiten)
  'https://www.srf.ch/news/schweiz/abstimmungen-29-november-das-war-der-abstimmungssonntag',
  'https://www.srf.ch/news/dialog/bundesratswahlen-wilde-bundesratswahl-schnegg-haelt-sich-alle-optionen-offen',
  'https://www.srf.ch/news/schweiz/abstimmungen-29-november-das-war-der-abstimmungssonntag?utm_source=x&x=1',
  'https://www.nzz.ch/schweiz/aeschi-will-bundesrat-werden-will-ihn-auch-die-bundesversammlung-ld.10057158',
  'https://www.nzz.ch/wirtschaft/achtung-jetzt-hackt-die-ki-ld.10077080',
  'www.nzz.ch/meinung/liebesaffaere-in-lausanne-die-politik-entscheidet-opportunistisch-ld.10061757',
  'HTTPS://WWW.NZZ.CH/schweiz/aeschi-will-bundesrat-werden-will-ihn-auch-die-bundesversammlung-ld.10057158',
  'https://www.aargauerzeitung.ch/aargau/baden',
  // Wikipedia
  'https://de.wikipedia.org/wiki/Z%C3%BCrich',
  'https://de.wikipedia.org/wiki/Zürich',
  'https://de.m.wikipedia.org/wiki/Baden_AG',
  'https://de.wikipedia.org/wiki/Baden_(Aargau)',
  '(https://de.wikipedia.org/wiki/Baden_(Aargau)).',
  'https://en.wikipedia.org/wiki/Citation#History',
  'https://en.m.wikipedia.org/wiki/Albert_Einstein',
  'https://de.wikipedia.org/wiki/Spezial:Suche?search=Pest',
  // YouTube / Vimeo
  'https://youtu.be/dQw4w9WgXcQ',
  'https://youtu.be/dQw4w9WgXcQ?t=43',
  'https://www.youtube.com/shorts/dQw4w9WgXcQ',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=43s&list=RDdQw4w9WgXcQ',
  'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
  'https://vimeo.com/76979871',
  // DOI / ISBN / arXiv
  '10.1038/nature12373',
  'doi:10.1038/nature12373',
  'DOI: 10.1038/nature12373.',
  'https://dx.doi.org/10.1126/science.169.3946.635',
  'https://doi.org/10.1126/science.169.3946.635).',
  '(10.1038/nature12373)',
  '3-440-04200-X',
  '080442957X',
  'ISBN 978-3-257-23016-1',
  '978 3 257 23016 1',
  '9780140328721',
  '9780140328722',
  'arXiv:1706.03762',
  'https://arxiv.org/pdf/1706.03762.pdf',
  // Bücher-Shops
  'https://books.google.com/books?id=KjLHAOE7irsC',
  'https://www.amazon.de/Zauberberg-Thomas-Mann/dp/3596294312/ref=sr_1_1?crid=XYZ&keywords=zauberberg',
  'https://www.amazon.de/dp/0140328726',
  // PDFs / Behörden
  'https://www.admin.ch/dam/gov/de/Dokumente/beispiel.pdf',
  'https://www.bfs.admin.ch/bfs/de/home/statistiken/bevoelkerung.html',
  'https://example.com/',
  // Kaputt / Randfälle
  'mailto:test@example.com',
  'ftp://example.com/file.txt',
  'javascript:alert(1)',
  'localhost:3000/x',
  'http://192.168.1.1/admin',
  'hallo das ist kein link',
  '',
  '   \n  ',
  'https://example.com/ ' + 'a'.repeat(5000),
  'x'.repeat(5000),
  'https://www.srf.ch/news/schweiz https://www.nzz.ch/schweiz',
  'Siehe https://www.nzz.ch/wirtschaft/achtung-jetzt-hackt-die-ki-ld.10077080 dort',
  'https://www.nzz.ch/wirtschaft/achtung-jetzt-hackt-die-ki-ld.10077080\n',
  '\thttps://www.nzz.ch/wirtschaft/achtung-jetzt-hackt-die-ki-ld.10077080.',
];

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const list = only ? INPUTS.filter((i) => i.includes(only)) : INPUTS;
const show = (s: string) => JSON.stringify(s.length > 90 ? s.slice(0, 87) + '…' : s);

const run = async (input: string) => {
  const t0 = Date.now();
  const r = await resolveSource(input);
  const ms = Date.now() - t0;
  if (!r.ok) return `✗ ${show(input)}\n    FEHLER: ${r.error}\n`;
  const s = r.source;
  const t = toCitationType(s.type);
  const { warnings, confidence, type, ...rest } = s;
  const e = formatEntry(rest as any, t, {});
  const f = formatFootnote(rest as any, t, {});
  return [
    `• ${show(input)}  [${t}, ${ms} ms]`,
    `    QV: ${e.text}`,
    `    FN: ${f.text}`,
    [...new Set([...warnings, ...e.warnings, ...f.warnings])].length ? `    !!: ${[...new Set([...warnings, ...e.warnings, ...f.warnings])].join(' | ')}` : '',
    '',
  ].filter((x) => x !== '').join('\n');
};

// begrenzt parallel (Dienste sind langsam)
const results: string[] = new Array(list.length);
let next = 0;
await Promise.all(
  Array.from({ length: 5 }, async () => {
    while (next < list.length) {
      const i = next++;
      results[i] = await run(list[i]!);
    }
  }),
);
console.log(results.join('\n'));
