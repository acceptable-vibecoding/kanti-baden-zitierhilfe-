import { describe, expect, it } from 'vitest';
import { describePerson, parsePersonInput, personToInput, splitPersonInput } from '../src/ui/person-input';

describe('parsePersonInput', () => {
  it.each([
    ['Max Muster', { family: 'Muster', given: 'Max' }],
    ['Muster, Max', { family: 'Muster', given: 'Max' }],
    ['von der Leyen, Ursula', { family: 'von der Leyen', given: 'Ursula' }],
    ['Ursula von der Leyen', { family: 'von der Leyen', given: 'Ursula' }],
    ['Plato', { family: 'Plato' }],
  ])('%s', (input, expected) => {
    expect(parsePersonInput(input)).toMatchObject(expected);
  });

  it('leer -> null', () => {
    expect(parsePersonInput('  ')).toBeNull();
  });

  it('Organisationen werden erkannt', () => {
    expect(parsePersonInput('Bundesamt für Statistik')).toMatchObject({ family: 'Bundesamt für Statistik', isOrganization: true });
  });
});

describe('splitPersonInput', () => {
  it('eine Person bleibt eine Person', () => {
    expect(splitPersonInput('Muster, Max')).toEqual([{ family: 'Muster', given: 'Max' }]);
    expect(splitPersonInput('von der Leyen, Ursula')).toHaveLength(1);
  });

  it('A, B und C', () => {
    const r = splitPersonInput('Max Muster, Anna Beispiel und Hans Weber');
    expect(r.map((p) => `${p.family}|${p.given}`)).toEqual(['Muster|Max', 'Beispiel|Anna', 'Weber|Hans']);
  });

  it('invertierte Namen mit "und"', () => {
    const r = splitPersonInput('Muster, Max und Beispiel, Anna');
    expect(r.map((p) => `${p.family}|${p.given}`)).toEqual(['Muster|Max', 'Beispiel|Anna']);
  });

  it('mehrere Zeilen', () => {
    const r = splitPersonInput('Max Muster\r\nAnna Beispiel\n\n- Hans Weber\n2. Eva Roth');
    expect(r.map((p) => p.family)).toEqual(['Muster', 'Beispiel', 'Weber', 'Roth']);
  });

  it('Semikolon und &', () => {
    expect(splitPersonInput('Muster, Max; Beispiel, Anna')).toHaveLength(2);
    expect(splitPersonInput('Max Muster & Anna Beispiel')).toHaveLength(2);
  });

  it('Duplikate und Leeres entfallen', () => {
    expect(splitPersonInput('Max Muster\nMax Muster\n')).toHaveLength(1);
    expect(splitPersonInput('')).toEqual([]);
  });

  it('Organisationen werden nicht zerteilt', () => {
    expect(splitPersonInput('Bundesamt für Statistik & Partner')).toHaveLength(1);
  });
});

describe('Anzeige', () => {
  it('describePerson', () => {
    expect(describePerson({ family: 'Muster', given: 'Max' })).toBe('Nachname: Muster · Vorname: Max');
    expect(describePerson({ family: 'Plato' })).toBe('Nachname: Plato · Vorname: –');
    expect(describePerson({ family: 'SRF News', isOrganization: true })).toBe('Organisation: SRF News');
    expect(describePerson(null)).toBe('');
  });
  it('personToInput', () => {
    expect(personToInput({ family: 'Muster', given: 'Max' })).toBe('Muster, Max');
    expect(personToInput({ family: 'SRF', isOrganization: true, given: 'x' })).toBe('SRF');
  });
});
