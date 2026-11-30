import { describe, expect, it } from 'vitest';
import { parseOEmbed } from '../src/metadata/resolvers/video';
import { parseCsl, parseDataCite } from '../src/metadata/resolvers/doi';
import { parseGoogleBooks, parseOpenLibrary } from '../src/metadata/resolvers/books';
import { parseWikipediaSummary, parseWikipediaUrl } from '../src/metadata/resolvers/wikipedia';
import { parseArxivAtom } from '../src/metadata/resolvers/arxiv';
import { parseMicrolink } from '../src/metadata/resolvers/webpage';
import { canonicalVideoUrl, videoPlatform } from '../src/metadata/resolvers/video';
import { fixture, NOW } from './helpers';

const json = (n: string) => JSON.parse(fixture(n));

describe('Crossref / CSL', () => {
  it('Zeitschriftenartikel', () => {
    const s = parseCsl(json('crossref.json').message, NOW);
    expect(s.type).toBe('zeitschriftenartikel');
    expect(s.title).toBe('Nanometre-scale thermometry in a living cell');
    expect(s.authors).toEqual([
      { family: 'Kucsko', given: 'G.' },
      { family: 'Maurer', given: 'P. C.' },
    ]);
    expect(s.containerTitle).toBe('Nature');
    expect(s.volume).toBe('500');
    expect(s.issue).toBe('7457');
    expect(s.pages).toBe('460–465');
    expect(s.published).toEqual({ year: 2013, month: 7, day: 31 });
    expect(s.doi).toBe('10.1038/nature12373');
    expect(s.url).toBe('https://doi.org/10.1038/nature12373');
  });
  it('Buchkapitel mit Herausgeber, HTML im Titel, Auflage', () => {
    const s = parseCsl(json('crossref-chapter.json').message, NOW);
    expect(s.type).toBe('sammelband-beitrag');
    expect(s.title).toBe('Zitieren leicht gemacht');
    expect(s.editors).toEqual([{ family: 'Muster', given: 'Hans' }]);
    expect(s.containerTitle).toBe('Handbuch der Quellenarbeit');
    expect(s.edition).toBe('2');
    expect(s.place).toBe('Berlin');
    expect(s.published).toEqual({ year: 2019 });
    expect(s.isbn).toBe('9783030000011');
  });
  it('doi.org-CSL-JSON (title als String)', () => {
    const s = parseCsl({ type: 'article-journal', title: 'Foo', author: [{ family: 'A', given: 'B' }], 'container-title': 'J', issued: { 'date-parts': [[2020, 5]] }, DOI: '10.1/x' }, NOW);
    expect(s.type).toBe('zeitschriftenartikel');
    expect(s.published).toEqual({ year: 2020, month: 5 });
  });
  it('Organisation als Autor (name)', () => {
    const s = parseCsl({ type: 'report', title: 'R', author: [{ name: 'World Health Organization' }], issued: { 'date-parts': [[2020]] } }, NOW);
    expect(s.authors[0].isOrganization).toBe(true);
  });
  it('DataCite (arXiv)', () => {
    const s = parseDataCite(json('datacite-arxiv.json'), NOW, 'https://arxiv.org/abs/1706.03762');
    expect(s.title).toBe('Attention Is All You Need');
    expect(s.authors[0]).toEqual({ family: 'Vaswani', given: 'Ashish' });
    expect(s.published).toEqual({ year: 2017, month: 6, day: 12 });
  });
});

describe('Bücher', () => {
  it('OpenLibrary', () => {
    const s = parseOpenLibrary(json('openlibrary.json'), '9783257230161', NOW)!;
    expect(s.type).toBe('buch');
    expect(s.title).toBe('Der Titel');
    expect(s.subtitle).toBe('Ein Untertitel');
    expect(s.authors).toEqual([{ family: 'Frisch', given: 'Max' }]);
    expect(s.publisher).toBe('Diogenes');
    expect(s.place).toBe('Zürich');
    expect(s.published).toEqual({ year: 1996 });
    expect(s.isbn).toBe('9783257230161');
  });
  it('Google Books', () => {
    const s = parseGoogleBooks(json('google-books.json'), '9783257230161', NOW)!;
    expect(s.authors).toEqual([{ family: 'Frisch', given: 'Max' }, { family: 'Beispiel', given: 'Anna' }]);
    expect(s.publisher).toBe('Diogenes Verlag');
    expect(s.published).toEqual({ year: 1996 });
  });
  it('leere Antworten -> null', () => {
    expect(parseOpenLibrary({}, '1', NOW)).toBeNull();
    expect(parseGoogleBooks({ totalItems: 0 }, '1', NOW)).toBeNull();
  });
});

describe('Echte API-Antworten (30.11.2026)', () => {
  it('Crossref Nature', () => {
    const s = parseCsl(json('crossref-nature.json').message, NOW);
    expect(s.title).toBe('Nanometre-scale thermometry in a living cell');
    expect(s.authors.length).toBeGreaterThan(5);
    expect(s.authors[0]).toEqual({ family: 'Kucsko', given: 'G.' });
    expect(s.containerTitle).toBe('Nature');
    expect(s.published).toEqual({ year: 2013, month: 7, day: 31 });
  });
  it('OpenLibrary: Diogenes-Buch', () => {
    const s = parseOpenLibrary(json('openlibrary-real.json'), '9783257230161', NOW)!;
    expect(s.authors).toEqual([{ family: 'van der Post', given: 'Laurens' }]);
    expect(s.publisher).toBe('Diogenes Verlag');
    expect(s.published).toEqual({ year: 1998 });
  });
  it('noembed YouTube: Kanal als Person', () => {
    const s = parseOEmbed(json('noembed-youtube.json'), 'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', NOW);
    expect(s.authors).toEqual([{ family: 'Astley', given: 'Rick' }]);
    expect(s.title).toMatch(/Never Gonna Give You Up/);
  });
});

describe('Wikipedia', () => {
  it('URL-Erkennung', () => {
    expect(parseWikipediaUrl('https://de.wikipedia.org/wiki/Baden_AG')).toEqual({ lang: 'de', title: 'Baden AG' });
    expect(parseWikipediaUrl('https://de.m.wikipedia.org/wiki/Z%C3%BCrich')).toEqual({ lang: 'de', title: 'Zürich' });
    expect(parseWikipediaUrl('https://en.wikipedia.org/w/index.php?title=Cat&oldid=5')).toEqual({ lang: 'en', title: 'Cat' });
    expect(parseWikipediaUrl('https://de.wikipedia.org/')).toBeNull();
    expect(parseWikipediaUrl('https://example.org/wiki/X')).toBeNull();
  });
  it('Summary: updated aus timestamp, kein Autor', () => {
    const s = parseWikipediaSummary(json('wikipedia-summary.json'), 'de', 'https://de.m.wikipedia.org/wiki/Baden_AG', NOW);
    expect(s.type).toBe('wikipedia');
    expect(s.title).toBe('Baden AG');
    expect(s.updated).toEqual({ year: 2024, month: 5, day: 2 });
    expect(s.authors).toEqual([]);
    expect(s.url).toBe('https://de.wikipedia.org/wiki/Baden_AG');
    expect(s.publisher).toBe('Wikimedia Foundation');
  });
});

describe('Video', () => {
  it('YouTube-oEmbed', () => {
    const s = parseOEmbed(json('youtube-oembed.json'), 'youtube', 'https://www.youtube.com/watch?v=abc', NOW);
    expect(s.type).toBe('video');
    expect(s.title).toBe('Wie funktioniert das Wahlsystem?');
    expect(s.authors).toHaveLength(1);
    expect(s.authors[0].family).toMatch(/Kanal/);
    expect(s.platform).toBe('YouTube');
    expect(s.confidence.authors).toBe('low');
    expect(s.warnings.join(' ')).toMatch(/Kanal/);
  });
  it('Plattform- und URL-Erkennung', () => {
    expect(videoPlatform('youtu.be')).toBe('youtube');
    expect(videoPlatform('m.youtube.com')).toBe('youtube');
    expect(videoPlatform('vimeo.com')).toBe('vimeo');
    expect(videoPlatform('srf.ch')).toBeNull();
    expect(canonicalVideoUrl('https://youtu.be/dQw4w9WgXcQ?t=5', 'youtube')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(canonicalVideoUrl('https://www.youtube.com/shorts/abcdefghijk', 'youtube')).toBe('https://www.youtube.com/watch?v=abcdefghijk');
    expect(canonicalVideoUrl('https://vimeo.com/channels/x/76979871', 'vimeo')).toBe('https://vimeo.com/76979871');
  });
});

describe('arXiv Atom / Microlink', () => {
  it('Atom', () => {
    const s = parseArxivAtom(fixture('arxiv-atom.xml'), '1706.03762', NOW)!;
    expect(s.title).toBe('Attention Is All You Need');
    expect(s.authors.map((a) => a.family)).toEqual(['Vaswani', 'Shazeer']);
    expect(s.published).toEqual({ year: 2017, month: 6, day: 12 });
  });
  it('Microlink', () => {
    const s = parseMicrolink(json('microlink.json'), 'https://www.bafu.admin.ch/klimabericht', NOW)!;
    expect(s.title).toBe('Klimabericht 2023 – Bundesamt für Umwelt');
    expect(s.authors).toEqual([{ family: 'Bundesamt für Umwelt', isOrganization: true }]);
    expect(s.siteName).toBe('BAFU');
    expect(s.published).toEqual({ year: 2023, month: 9, day: 14 });
    expect(parseMicrolink({ status: 'fail' }, 'https://x.org', NOW)).toBeNull();
  });
});
