import { describe, expect, it } from 'vitest';
import { detectInput, parseAuthors, resolveSource } from '../src/metadata';
import { clock, fakeFetch, fixture } from './helpers';

const opts = (routes: Parameters<typeof fakeFetch>[0]) => ({ now: clock, fetchImpl: fakeFetch(routes), timeoutMs: 500 });

describe('Eingaben aus der Praxis (Copy-paste)', () => {
  it('DOI in Klammern / mit Satzzeichen / Präfix', () => {
    for (const s of ['(10.1038/nature12373)', '10.1038/nature12373.', 'doi:10.1038/nature12373', 'DOI: 10.1038/nature12373,', 'https://dx.doi.org/10.1038/nature12373).']) {
      const d = detectInput(s);
      expect(d.ok && d.kind === 'doi' && d.doi, s).toBe('10.1038/nature12373');
    }
  });
  it('DOI, die auf ")" endet, behält sie', () => {
    const d = detectInput('10.1016/S0140-6736(20)30183-5');
    expect(d.ok && d.kind === 'doi' && d.doi).toBe('10.1016/S0140-6736(20)30183-5');
    const d2 = detectInput('10.1002/(SICI)1097-0258');
    expect(d2.ok && d2.kind === 'doi' && d2.doi).toBe('10.1002/(SICI)1097-0258');
  });
  it('ISBN-10 mit X, mit Leerzeichen', () => {
    const a = detectInput('080442957X');
    const b = detectInput('0-8044-2957-X');
    expect(a).toMatchObject({ ok: true, kind: 'isbn', isbn: '9780804429573' });
    expect(b).toEqual(a);
    expect(detectInput('978 3 257 23016 1')).toMatchObject({ kind: 'isbn', isbn: '9783257230161' });
  });
  it('Amazon-Link mit ISBN-10 im Pfad -> ISBN', () => {
    expect(detectInput('https://www.amazon.de/Zauberberg-Thomas-Mann/dp/3596294312/ref=sr_1_1?crid=X')).toMatchObject({ kind: 'isbn', isbn: '9783596294312' });
    expect(detectInput('https://www.amazon.com/dp/0140328726')).toMatchObject({ kind: 'isbn', isbn: '9780140328721' });
    // keine gültige ISBN (z. B. Kindle-ASIN): normaler Link
    expect(detectInput('https://www.amazon.de/dp/B08XYZ1234')).toMatchObject({ kind: 'url' });
  });
  it('Link im Fliesstext oder mehrere Links: erster Link mit Hinweis', () => {
    const one = detectInput('Siehe https://www.nzz.ch/schweiz/x-ld.1 dort');
    expect(one).toMatchObject({ ok: true, kind: 'url', url: 'https://www.nzz.ch/schweiz/x-ld.1' });
    expect(one.ok && one.notice).toMatch(/übernommen/);
    const two = detectInput('https://www.srf.ch/news/a https://www.nzz.ch/schweiz/b');
    expect(two).toMatchObject({ ok: true, kind: 'url', url: 'https://www.srf.ch/news/a' });
    expect(two.ok && two.notice).toMatch(/mehrere Links/);
    expect(detectInput('hallo das ist kein link').ok).toBe(false);
  });
  it('Müll bleibt Fehler mit deutscher Meldung', () => {
    for (const s of ['', '   \n ', 'mailto:a@b.ch', 'ftp://x.ch/a', 'javascript:alert(1)', 'x'.repeat(5000), 'http://192.168.0.1/']) {
      const d = detectInput(s);
      expect(d.ok, s.slice(0, 20)).toBe(false);
      if (!d.ok) expect(d.error).toMatch(/[A-Za-zäöü]{4}/);
    }
  });
  it('Google-Books-Link wird über die Books-API aufgelöst (kein Autoren-Müll)', async () => {
    const d = detectInput('https://books.google.com/books?id=KjLHAOE7irsC&redir_esc=y');
    expect(d).toMatchObject({ ok: true, kind: 'googlebooks', id: 'KjLHAOE7irsC' });
    const vol = JSON.stringify({ volumeInfo: { title: 'The Black Death', subtitle: '1346-1353', authors: ['Ole Jørgen Benedictow'], publisher: 'Boydell', publishedDate: '2004' } });
    const r = await resolveSource('https://books.google.com/books?id=KjLHAOE7irsC', opts([[/googleapis\.com\/books\/v1\/volumes\/KjLHAOE7irsC/, vol]]));
    expect(r.ok && r.source.type).toBe('buch');
    expect(r.ok && r.source.authors[0]).toMatchObject({ family: 'Benedictow' });
    expect(r.ok && r.source.title).toBe('The Black Death');
  });
  it('Hinweis zu mehreren Links erscheint in den Warnungen', async () => {
    const r = await resolveSource('https://example.com/a https://example.com/b', opts([[/./, fixture('blog-plain.html')]]));
    expect(r.ok && r.source.warnings.join(' ')).toMatch(/mehrere Links/);
  });
});

describe('Autorenzeilen von SRF & Co.', () => {
  it('"Name / Agentur" -> nur die Person', () => {
    expect(parseAuthors('Philippe Revaz / RTS')).toEqual([{ family: 'Revaz', given: 'Philippe' }]);
  });
  it('Agentur-Kürzel-Kette ist kein Autor', () => {
    expect(parseAuthors('agenturen/srf/schh')).toEqual([]);
  });
  it('reine Agentur bleibt Organisation', () => {
    expect(parseAuthors('SDA')).toEqual([{ family: 'SDA', isOrganization: true }]);
  });
});

describe('Autoren-Müll', () => {
  it('Biografie-Satz ist kein Autor, Liste mit "A / B" wird getrennt', () => {
    expect(parseAuthors('OLE J. BENEDICTOW is Professor of History at the University of Oslo.')).toEqual([]);
    expect(parseAuthors(['Philippe Revaz / RTS'])).toEqual([{ family: 'Revaz', given: 'Philippe' }]);
  });
});

import { sanitizeData } from '../src/ui/store';
import { formatEntry } from '../src/citation';

describe('Gespeicherte Daten mit falscher Form (localStorage von Hand/alt)', () => {
  it('sanitizeData macht daraus formatierbare Daten', () => {
    const d = sanitizeData({ authors: 'kein array', published: 'x', url: 5, title: { x: 1 }, editors: [null, { family: 7 }, { family: 'A', given: 'B' }], accessed: { year: 2025 } });
    expect(d.authors).toEqual([]);
    expect(d.published).toBeUndefined();
    expect(d.url).toBe('5');
    expect(d.title).toBeUndefined();
    expect(d.editors).toEqual([{ family: 'A', given: 'B' }]);
    expect(d.accessed).toBeUndefined();
    expect(() => formatEntry(d, 'buch')).not.toThrow();
  });
});
