import { describe, expect, it } from 'vitest';
import { detectInput, normalizeUrl } from '../src/metadata';
import { formatEntry } from '../src/citation';
import { cleanData } from '../src/ui/form-data';

const urlOf = (s: string) => {
  const d = detectInput(s);
  if (!d.ok || d.kind !== 'url') throw new Error('not url: ' + s);
  return d.url;
};

describe('URL-Bereinigung', () => {
  it('entfernt Tracking, behält normale Parameter', () => {
    expect(urlOf('https://www.srf.ch/a?x=1&utm_source=n&fbclid=z')).toBe('https://www.srf.ch/a?x=1');
  });
  it('normalizeUrl ist idempotent und stimmt mit der Eingabe-Erkennung überein', () => {
    for (const u of [
      'https://www.srf.ch/a?x=1&utm_source=n',
      'https://de.wikipedia.org/wiki/Zürich',
      'https://de.wikipedia.org/wiki/Z%C3%BCrich_(Stadt)',
      'WWW.NZZ.CH/schweiz/x-ld.1.',
      'https://example.com/a%20b?q=%C3%A4#frag',
    ]) {
      const once = normalizeUrl(u);
      expect(normalizeUrl(once)).toBe(once);
    }
    expect(normalizeUrl('https://www.srf.ch/a?x=1&utm_source=n')).toBe(urlOf('https://www.srf.ch/a?x=1&utm_source=n'));
  });
  it('Umlaute im Pfad bleiben lesbar, Leerzeichen kodiert', () => {
    expect(urlOf('https://de.wikipedia.org/wiki/Z%C3%BCrich')).toBe('https://de.wikipedia.org/wiki/Zürich');
    expect(urlOf('https://example.com/a%20b')).toBe('https://example.com/a%20b');
  });
  it('schliessende Klammer gehört zum Link, wenn sie öffnet (Wikipedia)', () => {
    expect(urlOf('https://de.wikipedia.org/wiki/Baden_(Aargau)')).toBe('https://de.wikipedia.org/wiki/Baden_(Aargau)');
    expect(urlOf('(https://www.srf.ch/news/x).')).toBe('https://www.srf.ch/news/x');
    expect(urlOf('https://www.srf.ch/news/x),')).toBe('https://www.srf.ch/news/x');
  });
  it('Vorschau (cleanData) und gespeicherte Daten verwenden dieselbe URL', () => {
    const raw = { authors: [], title: 'T', url: ' https://www.srf.ch/a?x=1&utm_campaign=q ' };
    const a = cleanData(raw);
    const b = cleanData(a as Record<string, unknown>);
    expect(a.url).toBe('https://www.srf.ch/a?x=1');
    expect(b.url).toBe(a.url);
    expect(formatEntry(a, 'webseite').text).toContain('https://www.srf.ch/a?x=1, abgerufen');
  });
});
