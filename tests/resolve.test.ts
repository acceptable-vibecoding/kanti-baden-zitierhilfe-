import { describe, expect, it } from 'vitest';
import { resolveSource } from '../src/metadata';
import { clock, fakeFetch, fixture } from './helpers';

const opts = (routes: Parameters<typeof fakeFetch>[0]) => ({ now: clock, fetchImpl: fakeFetch(routes), timeoutMs: 500 });

describe('resolveSource (Integration mit Fake-fetch)', () => {
  it('ungültige Eingabe -> Fehler', async () => {
    const r = await resolveSource('hallo', opts([]));
    expect(r).toEqual({ ok: false, error: 'Das sieht nicht wie ein Link, eine DOI oder eine ISBN aus.' });
  });

  it('DOI via Crossref', async () => {
    const r = await resolveSource('https://doi.org/10.1038/nature12373', opts([[/api\.crossref\.org\/works\/10\.1038\/nature12373/, fixture('crossref.json')]]));
    expect(r.ok && r.source.title).toBe('Nanometre-scale thermometry in a living cell');
  });

  it('DOI: Crossref down -> doi.org CSL-Fallback', async () => {
    const csl = JSON.stringify({ type: 'article-journal', title: 'Fallback', author: [{ family: 'A', given: 'B' }], issued: { 'date-parts': [[2020]] } });
    const r = await resolveSource('10.1234/abc', opts([[/crossref/, { status: 500 }], [/doi\.org\/10\.1234\/abc/, csl]]));
    expect(r.ok && r.source.title).toBe('Fallback');
  });

  it('DOI nirgends gefunden -> Teilergebnis mit Warnung, kein Wurf', async () => {
    const r = await resolveSource('10.1234/abc', opts([]));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.source.doi).toBe('10.1234/abc');
      expect(r.source.warnings[0]).toMatch(/keine Daten/);
    }
  });

  it('ISBN: OpenLibrary, Lücken aus Google Books', async () => {
    const ol = JSON.parse(fixture('openlibrary.json'));
    const k = Object.keys(ol)[0];
    delete ol[k].publishers;
    const r = await resolveSource('978-3-257-23016-1', opts([[/openlibrary/, JSON.stringify(ol)], [/googleapis/, fixture('google-books.json')]]));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.source.publisher).toBe('Diogenes Verlag');
      expect(r.source.place).toBe('Zürich');
      expect(r.source.isbn).toBe('9783257230161');
    }
  });

  it('ISBN: beide Dienste down -> Teilergebnis', async () => {
    const r = await resolveSource('978-0-306-40615-7', opts([]));
    expect(r.ok && r.source.type).toBe('buch');
    expect(r.ok && r.source.warnings.length).toBeGreaterThan(0);
  });

  it('arXiv via DataCite', async () => {
    const r = await resolveSource('arXiv:1706.03762', opts([[/datacite/, fixture('datacite-arxiv.json')]]));
    expect(r.ok && r.source.containerTitle).toBe('arXiv');
    expect(r.ok && r.source.warnings.join()).toMatch(/Preprint/);
  });

  it('Wikipedia', async () => {
    const r = await resolveSource('https://de.wikipedia.org/wiki/Baden_AG', opts([[/rest_v1\/page\/summary\/Baden_AG/, fixture('wikipedia-summary.json')]]));
    expect(r.ok && r.source.type).toBe('wikipedia');
    expect(r.ok && r.source.updated).toEqual({ year: 2024, month: 5, day: 2 });
  });

  it('Wikipedia: API down -> Titel aus URL', async () => {
    const r = await resolveSource('https://de.wikipedia.org/wiki/Baden_AG', opts([]));
    expect(r.ok && r.source.title).toBe('Baden AG');
    expect(r.ok && r.source.confidence.title).toBe('low');
  });

  it('YouTube: noembed-Antwort', async () => {
    const r = await resolveSource('https://youtu.be/dQw4w9WgXcQ?si=abc', opts([[/noembed\.com/, fixture('youtube-oembed.json')]]));
    expect(r.ok && r.source.type).toBe('video');
    expect(r.ok && r.source.url).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('Webseite: erster Proxy kaputt, zweiter liefert HTML', async () => {
    const r = await resolveSource('https://www.srf.ch/news/x?utm_source=a', opts([
      [/allorigins/, { status: 502 }],
      [/codetabs.*srf\.ch%2Fnews%2Fx/, fixture('srf-article.html')],
    ]));
    expect(r.ok && r.source.type).toBe('online-zeitung');
    expect(r.ok && r.source.title).toMatch(/Velowege/);
    expect(r.ok && r.source.url).toBe('https://www.srf.ch/news/x');
  });

  it('Webseite: Proxies blockiert, Microlink liefert', async () => {
    const r = await resolveSource('https://www.bafu.admin.ch/klimabericht', opts([[/microlink/, fixture('microlink.json')]]));
    expect(r.ok && r.source.title).toMatch(/Klimabericht/);
  });

  it('Webseite: Cloudflare-Seite statt Inhalt -> Teilergebnis', async () => {
    const r = await resolveSource('https://www.nzz.ch/x', opts([[/allorigins|codetabs|corsproxy/, fixture('blocked.html')]]));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.source.title).toBeUndefined();
      expect(r.source.siteName).toBe('Neue Zürcher Zeitung');
      expect(r.source.warnings[0]).toMatch(/nicht automatisch gelesen/);
    }
  });

  it('Webseite: alles down / Timeout -> Teilergebnis, kein Wurf', async () => {
    const hang = () => new Promise<Response>(() => {});
    const r = await resolveSource('https://example.org/artikel', {
      now: clock,
      timeoutMs: 100,
      fetchImpl: ((_u: any, init?: RequestInit) =>
        new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('abort', 'AbortError'))))) as typeof fetch,
    });
    void hang;
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.source.url).toBe('https://example.org/artikel');
      expect(r.source.siteName).toBe('example.org');
      expect(r.source.warnings.length).toBeGreaterThan(0);
    }
  }, 10000);

  it('PDF: Titel aus Dateiname, niedrige Konfidenz', async () => {
    const r = await resolveSource('https://www.bfs.admin.ch/dokumente/Jahresbericht_2023-final.pdf', opts([]));
    expect(r.ok && r.source.type).toBe('andere');
    expect(r.ok && r.source.title).toBe('Jahresbericht 2023-final');
    expect(r.ok && r.source.confidence.title).toBe('low');
  });

  it('Bild-URL', async () => {
    const r = await resolveSource('https://example.org/foto.JPG', opts([]));
    expect(r.ok && r.source.type).toBe('bild');
  });

  it('wissenschaftliche Seite mit DOI wird mit Crossref angereichert', async () => {
    const r = await resolveSource('https://journal.example.org/article/42', opts([
      [/allorigins/, fixture('scholarly.html')],
      [/crossref\.org\/works\/10\.1234/, JSON.stringify({ message: { type: 'journal-article', title: ['Crossref-Titel'], author: [{ given: 'J', family: 'S' }], 'container-title': ['JoE'], issued: { 'date-parts': [[2021, 6, 15]] }, DOI: '10.1234/joe.2021.0042' } })],
    ]));
    expect(r.ok && r.source.title).toBe('Crossref-Titel');
    expect(r.ok && r.source.url).toBe('https://journal.example.org/article/42');
    expect(r.ok && r.source.volume).toBe('12');
  });
});
