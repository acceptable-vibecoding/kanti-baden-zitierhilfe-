import { describe, expect, it } from 'vitest';
import { expandYear, parseDateInput } from '../src/ui/date-parse';

const NOW = new Date(2026, 11, 1); // 01.12.2026
const p = (s: string) => parseDateInput(s, NOW);

describe('parseDateInput: gültige Eingaben', () => {
  it.each([
    ['12.3.2024', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['12.03.2024', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['  12 . 3 . 2024 ', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['12.03.24', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['12.03.26', { year: 2026, month: 3, day: 12 }, '12.03.2026'],
    ['12.03.27', { year: 1927, month: 3, day: 12 }, '12.03.1927'],
    ['12/3/2024', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['12-3-2024', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['2024-03-12', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['2024-3-2', { year: 2024, month: 3, day: 2 }, '02.03.2024'],
    ['2024-03-12T10:00:00', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['12. März 2024', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['12 maerz 2024', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['1. Jan. 2020', { year: 2020, month: 1, day: 1 }, '01.01.2020'],
    ['12 Dez 24', { year: 2024, month: 12, day: 12 }, '12.12.2024'],
    ['March 12, 2024', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['29.02.2024', { year: 2024, month: 2, day: 29 }, '29.02.2024'],
    ['12032024', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['120324', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
    ['12.3.2024.', { year: 2024, month: 3, day: 12 }, '12.03.2024'],
  ])('%s', (input, parts, norm) => {
    const r = p(input);
    expect(r).toMatchObject({ status: 'ok', parts, precision: 'day', normalized: norm });
  });

  it.each([
    ['März 2024', { year: 2024, month: 3 }, '03.2024'],
    ['mär 24', { year: 2024, month: 3 }, '03.2024'],
    ['3.2024', { year: 2024, month: 3 }, '03.2024'],
    ['03/2024', { year: 2024, month: 3 }, '03.2024'],
    ['2024-03', { year: 2024, month: 3 }, '03.2024'],
  ])('Monat und Jahr: %s', (input, parts, norm) => {
    expect(p(input)).toMatchObject({ status: 'ok', parts, precision: 'month', normalized: norm });
  });

  it.each([['2024'], [' 1998 '], ['2026']])('nur Jahr: %s', (input) => {
    const r = p(input);
    expect(r).toMatchObject({ status: 'ok', precision: 'year' });
  });

  it('Jahr wird nicht mit Monat/Tag ergänzt', () => {
    expect(p('1998')).toEqual({ status: 'ok', parts: { year: 1998 }, precision: 'year', normalized: '1998' });
  });

  it('heutiges Datum ist erlaubt', () => {
    expect(p('01.12.2026')).toMatchObject({ status: 'ok' });
    expect(p('12.2026')).toMatchObject({ status: 'ok' });
  });
});

describe('parseDateInput: leer und ungültig', () => {
  it('leer', () => {
    expect(p('')).toEqual({ status: 'empty' });
    expect(p('   ')).toEqual({ status: 'empty' });
  });

  it.each([
    ['31.02.2024', /gibt es nicht/],
    ['30.02.2024', /gibt es nicht/],
    ['29.02.2023', /gibt es nicht/],
    ['31.04.2024', /gibt es nicht/],
    ['12.13.2024', /Monat 13/],
    ['12.00.2024', /Monat 0/],
    ['0.3.2024', /Tag 0/],
    ['32.1.2024', /Tag 32/],
    ['13/2024', /Monat 13/],
    ['02.12.2026', /Zukunft/],
    ['01.2027', /Zukunft/],
    ['2027', /Zukunft/],
    ['2099', /Zukunft/],
    ['12.03.2099', /Zukunft/],
    ['0999', /nicht möglich/],
    ['12.3.202', /zwei- oder vierstellig/],
    ['12.3', /Jahr/],
    ['12. März', /Jahr/],
    ['Smarch 2024', /kenne ich nicht/],
    ['12. Foo 2024', /kenne ich nicht/],
    ['hallo', /nicht als Datum/],
    ['123', /nicht als Datum/],
    ['12345', /nicht als Datum/],
    ['1.2.3.4', /nicht als Datum/],
  ])('%s -> Fehler', (input, msg) => {
    const r = p(input);
    expect(r.status).toBe('error');
    if (r.status === 'error') expect(r.message).toMatch(msg);
  });
});

describe('expandYear', () => {
  it('Schwelle ist das aktuelle Jahr', () => {
    expect(expandYear(26, NOW)).toBe(2026);
    expect(expandYear(0, NOW)).toBe(2000);
    expect(expandYear(27, NOW)).toBe(1927);
    expect(expandYear(99, NOW)).toBe(1999);
  });
});
