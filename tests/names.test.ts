import { describe, expect, it } from 'vitest';
import { isJunkAuthor, parseAuthors, parsePerson } from '../src/metadata/names';

describe('parsePerson', () => {
  it.each([
    ['Max Muster', { family: 'Muster', given: 'Max' }],
    ['Muster, Max', { family: 'Muster', given: 'Max' }],
    ['Max Peter Muster', { family: 'Muster', given: 'Max Peter' }],
    ['Ursula von der Leyen', { family: 'von der Leyen', given: 'Ursula' }],
    ['von der Leyen, Ursula', { family: 'von der Leyen', given: 'Ursula' }],
    ['Ludwig van Beethoven', { family: 'van Beethoven', given: 'Ludwig' }],
    ['Dr. med. Max Muster', { family: 'Muster', given: 'Max' }],
    ['Prof. Dr. Eva Meier', { family: 'Meier', given: 'Eva' }],
    ['Dr. Max Muster-Meier', { family: 'Muster-Meier', given: 'Max' }],
    ['By Jane Doe', { family: 'Doe', given: 'Jane' }],
    ['Von Anna Beispiel', { family: 'Beispiel', given: 'Anna' }],
    ['Text: Anna Beispiel', { family: 'Beispiel', given: 'Anna' }],
    ['Smith, J. K.', { family: 'Smith', given: 'J. K.' }],
    ['J. R. R. Tolkien', { family: 'Tolkien', given: 'J. R. R.' }],
    ['MAX MUSTER', { family: 'Muster', given: 'Max' }],
    ['Max Muster (SDA)', { family: 'Muster', given: 'Max' }],
    ['Max Muster, Redaktor', { family: 'Muster', given: 'Max' }],
    ['Prof. em. Dr. Hans Muster', { family: 'Muster', given: 'Hans' }],
  ])('%s', (input, expected) => {
    expect(parsePerson(input)).toEqual(expected);
  });
  it('Einzelnes Wort bleibt Nachname', () => {
    expect(parsePerson('Muster')).toEqual({ family: 'Muster' });
  });
  it.each(['Bundesamt für Statistik', 'SRF News', 'Redaktion', 'Keystone-SDA', 'Universität Zürich', 'Swiss Re AG', 'BBC', 'Die Redaktion'])(
    'Organisation: %s',
    (n) => {
      const p = parsePerson(n);
      expect(p?.isOrganization).toBe(true);
      expect(p?.family).toBe(n);
    },
  );
  it('Seitenname als Autor -> Organisation', () => {
    expect(parsePerson('Watson', { siteName: 'watson', domain: 'watson.ch' })).toEqual({ family: 'Watson', isOrganization: true });
    expect(parsePerson('20 Minuten', { siteName: '20 Minuten' })?.isOrganization).toBe(true);
  });
  it.each(['https://www.facebook.com/max.muster', 'http://example.com', 'www.example.com/autor', '@maxmuster', 'max@example.com', 'admin', 'Unknown', 'null', '12345', '', ' '])(
    'Junk: "%s"',
    (j) => {
      expect(parsePerson(j)).toBeNull();
      if (j.trim()) expect(isJunkAuthor(j)).toBe(true);
    },
  );
});

describe('parseAuthors', () => {
  it('"A und B"', () => {
    expect(parseAuthors('Max Muster und Eva Meier')).toEqual([
      { family: 'Muster', given: 'Max' },
      { family: 'Meier', given: 'Eva' },
    ]);
  });
  it('"A, B & C"', () => {
    expect(parseAuthors('Max Muster, Eva Meier & Hans Beispiel').map((p) => p.family)).toEqual(['Muster', 'Meier', 'Beispiel']);
  });
  it('Semikolon und invertierte Namen', () => {
    expect(parseAuthors('Muster, Max; Meier, Eva')).toEqual([
      { family: 'Muster', given: 'Max' },
      { family: 'Meier', given: 'Eva' },
    ]);
  });
  it('"Muster, Max und Meier, Eva"', () => {
    expect(parseAuthors('Muster, Max and Meier, Eva').map((p) => p.family)).toEqual(['Muster', 'Meier']);
  });
  it('Liste: jeder Eintrag ein Name; Duplikate entfernt', () => {
    expect(parseAuthors(['Smith, John', 'Meier, Eva', 'John Smith'])).toHaveLength(2);
  });
  it('Junk wird gefiltert', () => {
    expect(parseAuthors(['https://facebook.com/x', 'Max Muster'])).toEqual([{ family: 'Muster', given: 'Max' }]);
    expect(parseAuthors(null)).toEqual([]);
  });
  it('Zeitung + Person', () => {
    const r = parseAuthors('Anna Beispiel, Redaktion', { siteName: 'X' });
    expect(r[0]).toEqual({ family: 'Beispiel', given: 'Anna' });
  });
});
