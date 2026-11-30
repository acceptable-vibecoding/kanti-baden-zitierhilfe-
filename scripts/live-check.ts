/**
 * Live-Test gegen die echten Endpunkte (kein Teil der Unit-Tests).
 *   npx tsx scripts/live-check.ts            # Zusammenfassung
 *   npx tsx scripts/live-check.ts --json     # volles SourceData als JSON
 * Hinter einem Proxy: NODE_USE_ENV_PROXY=1 HTTPS_PROXY=... npx tsx scripts/live-check.ts
 * Hinweis: Node sendet keinen Origin-Header; CORS wird hier NICHT geprüft (siehe README/Bericht: curl mit Origin).
 */
import { Window } from 'happy-dom';
import { resolveSource } from '../src/metadata';

const win = new Window();
(globalThis as any).DOMParser = win.DOMParser;

const INPUTS = [
  '10.1038/nature12373',
  'https://doi.org/10.1126/science.169.3946.635',
  '978-3-257-23016-1',
  '9780140328721',
  'https://de.wikipedia.org/wiki/Baden_AG',
  'https://en.wikipedia.org/wiki/Citation',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ&utm_source=x',
  'https://vimeo.com/76979871',
  'arXiv:1706.03762',
  'https://www.srf.ch/news/schweiz',
  'https://www.nzz.ch/schweiz',
  'https://www.theguardian.com/world',
  'https://www.bfs.admin.ch/bfs/de/home.html',
  'https://example.com/',
  'https://www.admin.ch/dam/gov/de/Dokumente/beispiel.pdf',
];

const fmt = (d?: { year?: number; month?: number; day?: number }) => (d?.year ? [d.day, d.month, d.year].filter(Boolean).join('.') : '–');
const json = process.argv.includes('--json');

for (const input of INPUTS) {
  const t0 = Date.now();
  const r = await resolveSource(input);
  const ms = Date.now() - t0;
  if (!r.ok) {
    console.log(`✗ ${input}\n    FEHLER: ${r.error}`);
    continue;
  }
  const s = r.source;
  if (json) {
    console.log(JSON.stringify({ input, ms, source: s }, null, 2));
    continue;
  }
  const authors = s.authors.map((a) => (a.isOrganization ? a.family : `${a.family}${a.given ? ', ' + a.given : ''}`)).join('; ') || '–';
  console.log(`• ${input}  (${ms} ms)`);
  console.log(`    typ=${s.type}  titel=${s.title ?? '–'}`);
  console.log(`    autor=${authors}  datum=${fmt(s.published)}  update=${fmt(s.updated)}  site=${s.siteName ?? '–'}`);
  if (s.warnings.length) console.log(`    hinweise: ${s.warnings.join(' | ')}`);
}
