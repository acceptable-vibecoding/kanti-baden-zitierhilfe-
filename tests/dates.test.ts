import { describe, expect, it } from 'vitest';
import { parseDate, parseIsoDuration } from '../src/metadata/dates';
import { NOW } from './helpers';

const p = (s: unknown) => parseDate(s, NOW);

describe('parseDate', () => {
  it.each([
    ['2024-03-12', { year: 2024, month: 3, day: 12 }],
    ['2024-03-12T06:15:00+01:00', { year: 2024, month: 3, day: 12 }],
    ['2024-03-12T23:59:59Z', { year: 2024, month: 3, day: 13 }],
    ['2024-03-12 10:00:00', { year: 2024, month: 3, day: 12 }],
    ['2021/06/15', { year: 2021, month: 6, day: 15 }],
    ['20240312', { year: 2024, month: 3, day: 12 }],
    ['2024-03', { year: 2024, month: 3 }],
    ['2024', { year: 2024 }],
    ['12.03.2024', { year: 2024, month: 3, day: 12 }],
    ['1.3.2024, 14:30 Uhr', { year: 2024, month: 3, day: 1 }],
    ['12. März 2024', { year: 2024, month: 3, day: 12 }],
    ['Dienstag, 12. März 2024', { year: 2024, month: 3, day: 12 }],
    ['3. Okt. 2022', { year: 2022, month: 10, day: 3 }],
    ['1. Januar 2000', { year: 2000, month: 1, day: 1 }],
    ['Tue, 12 Mar 2024 10:00:00 GMT', { year: 2024, month: 3, day: 12 }],
    ['March 12, 2024', { year: 2024, month: 3, day: 12 }],
    ['Mar 5th, 2024', { year: 2024, month: 3, day: 5 }],
    ['12 March 2024', { year: 2024, month: 3, day: 12 }],
    ['März 2024', { year: 2024, month: 3 }],
    ['March 1996', { year: 1996, month: 3 }],
    ['2024-02-29', { year: 2024, month: 2, day: 29 }],
  ])('%s', (s, e) => expect(p(s)).toEqual(e));

  it.each(['2023-02-29', '2024-13-01', '2024-00-10', '31.04.2024', '32. März 2024', '', 'gestern', 'foo', '0000-00-00', '1066-01-01', null, undefined])(
    'unmöglich/ungültig: %s',
    (s) => expect(p(s)).toBeUndefined(),
  );
  it('keine Daten in der Zukunft (Uhr: 15.01.2025)', () => {
    expect(p('2025-01-16')).toBeUndefined();
    expect(p('2025-01-15')).toEqual({ year: 2025, month: 1, day: 15 });
    expect(p('2025-02')).toBeUndefined();
    expect(p('2025-01')).toEqual({ year: 2025, month: 1 });
    expect(p('2026')).toBeUndefined();
    expect(p('1. Dezember 2030')).toBeUndefined();
  });
});

describe('parseIsoDuration', () => {
  it('formatiert', () => {
    expect(parseIsoDuration('PT3M33S')).toBe('3:33');
    expect(parseIsoDuration('PT1H2M3S')).toBe('1:02:03');
    expect(parseIsoDuration('PT45S')).toBe('0:45');
    expect(parseIsoDuration('foo')).toBeUndefined();
    expect(parseIsoDuration(undefined)).toBeUndefined();
  });
});
