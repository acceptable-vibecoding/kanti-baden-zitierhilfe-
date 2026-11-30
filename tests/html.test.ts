import { describe, expect, it } from 'vitest';
import { parseHtmlToSource, stripSiteSuffix } from '../src/metadata/html';
import { decodeEntities } from '../src/metadata/util';
import { fixture, NOW } from './helpers';

const NOW_2026 = new Date(2026, 11, 1);

describe('HTML-Parser', () => {
  it('SRF-Artikel (NewsArticle, og, JSON-LD)', () => {
    const { source: s, blocked } = parseHtmlToSource(fixture('srf-article.html'), 'https://www.srf.ch/news/regional/aargau-solothurn/neue-velowege-in-baden', NOW);
    expect(blocked).toBe(false);
    expect(s.type).toBe('online-zeitung');
    expect(s.title).toBe('Neue Velowege in Baden: Stadt investiert Millionen');
    expect(s.authors).toEqual([
      { family: 'Beispiel', given: 'Anna' },
      { family: 'Beispiel', given: 'Bruno' },
    ]);
    expect(s.published).toEqual({ year: 2024, month: 3, day: 12 });
    expect(s.updated).toEqual({ year: 2024, month: 3, day: 14 });
    expect(s.siteName).toBe('SRF News');
    expect(s.containerTitle).toBe('SRF News');
    expect(s.accessed).toEqual({ year: 2025, month: 1, day: 15 });
    expect(s.warnings).toEqual([]);
    expect(s.confidence.title).toBe('high');
  });

  it('NZZ-Artikel: @graph, @id-Referenzen, Entities, Titel-Suffix', () => {
    const { source: s } = parseHtmlToSource(fixture('nzz-article.html'), 'https://www.nzz.ch/schweiz/x', NOW);
    expect(s.type).toBe('online-zeitung');
    expect(s.title).toBe('Wie die Schweiz ihre Energie sichern will'); // JSON-LD-Headline gewinnt
    expect(s.siteName).toBe('Neue Zürcher Zeitung');
    expect(s.authors).toEqual([
      { family: 'Meier', given: 'Eva' },
      { family: 'Muster', given: 'Hans' },
    ]);
    expect(s.published).toEqual({ year: 2023, month: 11, day: 5 });
  });

  it('wissenschaftliche Seite: Highwire citation_*', () => {
    const { source: s } = parseHtmlToSource(fixture('scholarly.html'), 'https://journal.example.org/article/42', NOW);
    expect(s.type).toBe('zeitschriftenartikel');
    expect(s.title).toBe('Deep learning for citation parsing');
    expect(s.authors).toEqual([
      { family: 'Smith', given: 'John A.' },
      { family: 'Meier', given: 'Eva' },
    ]);
    expect(s.containerTitle).toBe('Journal of Examples');
    expect(s.volume).toBe('12');
    expect(s.issue).toBe('3');
    expect(s.pages).toBe('101–118');
    expect(s.doi).toBe('10.1234/joe.2021.0042');
    expect(s.published).toEqual({ year: 2021, month: 6, day: 15 });
    expect(s.publisher).toBe('Example Press');
  });

  it('einfacher Blog ohne Metadaten: Fallbacks mit niedriger Konfidenz', () => {
    const { source: s } = parseHtmlToSource(fixture('blog-plain.html'), 'https://gartenblog.example.org/herbst', NOW);
    expect(s.type).toBe('webseite');
    expect(s.title).toBe('Mein Garten im Herbst');
    expect(s.authors).toEqual([{ family: 'Sample', given: 'Lisa' }]);
    expect(s.confidence.authors).toBe('low');
    expect(s.published).toEqual({ year: 2022, month: 10, day: 3 });
    expect(s.siteName).toBe('gartenblog.example.org');
    expect(s.confidence.siteName).toBe('low');
    expect(s.warnings.join(' ')).toMatch(/Autor/);
  });

  it('Seite ganz ohne Autor/Datum: deutsche Warnungen', () => {
    const { source: s } = parseHtmlToSource('<html><head><title>Hallo</title></head><body><p>x</p></body></html>', 'https://example.org/', NOW);
    expect(s.warnings).toContain('Kein Autor gefunden – bitte prüfen.');
    expect(s.warnings).toContain('Kein Veröffentlichungsdatum gefunden – bitte prüfen.');
  });

  it('Blockier-Seite wird erkannt', () => {
    const r = parseHtmlToSource(fixture('blocked.html'), 'https://example.org/', NOW);
    expect(r.blocked).toBe(true);
  });

  it('zukünftiges Datum wird ignoriert', () => {
    const html = '<html><head><title>X Titel lang genug</title><meta property="article:published_time" content="2031-01-01"></head></html>';
    const { source: s } = parseHtmlToSource(html, 'https://example.org/a', NOW);
    expect(s.published).toBeUndefined();
  });

  it('Newsdomain ohne JSON-LD -> online-zeitung; Seitenname-Autor -> Organisation', () => {
    const html = '<html><head><title>Ein Artikel über etwas Wichtiges | watson</title><meta name="author" content="watson"></head></html>';
    const { source: s } = parseHtmlToSource(html, 'https://www.watson.ch/schweiz/artikel', NOW);
    expect(s.type).toBe('online-zeitung');
    expect(s.title).toBe('Ein Artikel über etwas Wichtiges');
    expect(s.authors).toEqual([{ family: 'watson', isOrganization: true }]);
  });

  it('kaputtes JSON-LD bricht nicht ab', () => {
    const html = '<html><head><title>Titel eines Dokuments</title><script type="application/ld+json">{not json</script></head></html>';
    expect(() => parseHtmlToSource(html, 'https://example.org/', NOW)).not.toThrow();
  });
});

describe('Echte Seiten (Stand 30.11.2026, gekürzt)', () => {
  it('SRF: og/itemprop-Daten; Kürzel "srf;wilh" ist kein Autor', () => {
    const { source: s } = parseHtmlToSource(fixture('srf-real.html'), 'https://www.srf.ch/news/schweiz/x', NOW_2026);
    expect(s.type).toBe('online-zeitung');
    expect(s.title).toBe('BSV-Chefin: «In der jetzigen Situation gibt es keine Tabus mehr»');
    expect(s.siteName).toBe('Schweizer Radio und Fernsehen (SRF)');
    expect(s.published).toEqual({ year: 2026, month: 11, day: 30 });
    // "srf" (Kürzel der Redaktion) entspricht dem Seitennamen -> Organisation; "wilh" wird verworfen
    expect(s.authors).toEqual([{ family: 'Schweizer Radio und Fernsehen (SRF)', isOrganization: true }]);
    expect(s.warnings.join(' ')).toMatch(/Organisation/);
  });
  it('NZZ: "Name, Ort" als Autor', () => {
    const { source: s } = parseHtmlToSource(fixture('nzz-real.html'), 'https://www.nzz.ch/schweiz/x-ld.1', NOW_2026);
    expect(s.type).toBe('online-zeitung');
    expect(s.authors).toEqual([{ family: 'Beispiel', given: 'Max' }]);
    expect(s.title).toBe('Gewalt gegen Ex-Partnerin: SVP-Nationalrat Hans Muster zu drei Jahren Freiheitsstrafe verurteilt');
    expect(s.published?.year).toBe(2026);
  });
});

describe('stripSiteSuffix', () => {
  it.each([
    ['Wie die Schweiz ihre Energie sichert | NZZ', ['Neue Zürcher Zeitung', 'NZZ'], 'Wie die Schweiz ihre Energie sichert'],
    ['Neue Velowege in Baden - SRF News', ['SRF News'], 'Neue Velowege in Baden'],
    ['Neue Velowege in Baden – SRF', ['SRF News', 'SRF'], 'Neue Velowege in Baden'],
    ['SRF | Neue Velowege in Baden', ['SRF'], 'Neue Velowege in Baden'],
    ['Ein Titel - mit Bindestrich im Satz', ['SRF'], 'Ein Titel - mit Bindestrich im Satz'],
    ['Schweiz – News und Hintergründe zum Inland | NZZ Nachrichten', ['Neue Zürcher Zeitung', 'NZZ'], 'Schweiz – News und Hintergründe zum Inland'],
    ['Erste Hilfe: Was tun bei Unfall | Rotes Kreuz', ['Schweizerisches Rotes Kreuz'], 'Erste Hilfe: Was tun bei Unfall | Rotes Kreuz'],
  ])('%s', (t, sites, e) => expect(stripSiteSuffix(t, sites, false)).toBe(e));
  it('aggressiv: kurzes unbekanntes Suffix', () => {
    expect(stripSiteSuffix('Mein Garten im Herbst - Gartenblog', [], true)).toBe('Mein Garten im Herbst');
  });
});

describe('decodeEntities', () => {
  it('numerisch, benannt, doppelt', () => {
    expect(decodeEntities('Z&uuml;rich &amp; Bern &#8211; &#x201E;Test&#x201C; &amp;#8211;')).toBe('Zürich & Bern – „Test“ –');
    expect(decodeEntities('&unbekannt; &#99999999999;')).toBe('&unbekannt; &#99999999999;');
  });
});
