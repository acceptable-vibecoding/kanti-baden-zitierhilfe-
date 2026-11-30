import { describe, expect, it } from 'vitest';
import { parseDate } from '../src/metadata/dates';
import { buildBookmarklet, isKbzPageMessage, resolveFromHtml, resolveSource } from '../src/metadata';
import { clock, fakeFetch, fixture, NOW } from './helpers';

const p = (s: string) => parseDate(s, NOW);

describe('Datum: Zeitstempel mit Zone -> Europe/Zurich', () => {
  it('Z kurz vor Mitternacht UTC -> nächster Tag in Zürich (Winter, +1)', () => {
    expect(p('2024-03-11T23:30:00Z')).toEqual({ year: 2024, month: 3, day: 12 });
  });
  it('Sommerzeit (+2): 22:30Z -> nächster Tag', () => {
    expect(p('2024-07-10T22:30:00Z')).toEqual({ year: 2024, month: 7, day: 11 });
    expect(p('2024-07-10T21:30:00Z')).toEqual({ year: 2024, month: 7, day: 10 });
  });
  it('Offset: New York Abend -> Zürich nächster Tag', () => {
    expect(p('2024-03-11T20:00:00-05:00')).toEqual({ year: 2024, month: 3, day: 12 });
  });
  it('Offset +01:00 bleibt gleich; Offset Tokio früh -> Vortag', () => {
    expect(p('2024-03-12T00:15:00+01:00')).toEqual({ year: 2024, month: 3, day: 12 });
    expect(p('2024-03-12T06:00:00+09:00')).toEqual({ year: 2024, month: 3, day: 11 });
  });
  it('Millisekunden, RFC mit GMT', () => {
    expect(p('2026-11-30T23:30:00.000Z')).toBeUndefined(); // 1.12.2026 in Zürich, aber nach "heute" (15.1.2025)
    expect(p('Mon, 11 Mar 2024 23:30:00 GMT')).toEqual({ year: 2024, month: 3, day: 12 });
  });
  it('ohne Zone / nur Datum: wie geschrieben', () => {
    expect(p('2024-03-11T23:30:00')).toEqual({ year: 2024, month: 3, day: 11 });
    expect(p('2024-03-11')).toEqual({ year: 2024, month: 3, day: 11 });
    expect(p('11.03.2024')).toEqual({ year: 2024, month: 3, day: 11 });
  });
  it('Jahreswechsel', () => {
    expect(p('2023-12-31T23:30:00Z')).toEqual({ year: 2024, month: 1, day: 1 });
  });
});

describe('resolveFromHtml', () => {
  it('wertet HTML ohne Netzwerk aus', () => {
    const r = resolveFromHtml(fixture('srf-article.html'), 'https://www.srf.ch/news/x?utm_source=a', { now: clock });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.source.type).toBe('online-zeitung');
      expect(r.source.title).toMatch(/Velowege/);
      expect(r.source.url).toBe('https://www.srf.ch/news/x');
    }
  });
  it('ungültige URL / Bot-Wall', () => {
    expect(resolveFromHtml('<html></html>', 'localhost').ok).toBe(false);
    expect(resolveFromHtml('<html></html>', '10.1038/nature12373').ok).toBe(false);
    const r = resolveFromHtml(fixture('blocked.html'), 'https://example.org/x', { now: clock });
    expect(r.ok && r.source.title).toBeUndefined();
  });
});

describe('Bookmarklet', () => {
  const good = { type: 'kbz-page', v: 1, url: 'https://example.org/a', html: '<html></html>' };
  it('Validator akzeptiert gültige Nachricht', () => expect(isKbzPageMessage(good)).toBe(true));
  it.each([
    [null], ['x'], [[]], [{ ...good, type: 'other' }], [{ ...good, v: 2 }], [{ ...good, url: 'javascript:alert(1)' }],
    [{ ...good, url: '' }], [{ ...good, url: 'https://a.ch/' + 'x'.repeat(3000) }], [{ ...good, html: '' }],
    [{ ...good, html: 'x'.repeat(1_500_001) }], [{ ...good, html: 5 }], [{ type: 'kbz-page', v: 1 }],
  ])('Validator lehnt ab: %#', (d) => expect(isKbzPageMessage(d)).toBe(false));
  it('buildBookmarklet: javascript:-URL, ohne eval/fremden Code', () => {
    const b = buildBookmarklet('https://user.github.io/kanti-baden-zitierhilfe/#alt');
    expect(b.startsWith('javascript:')).toBe(true);
    const code = decodeURIComponent(b.slice(11));
    expect(code).toContain('u="https://user.github.io/kanti-baden-zitierhilfe/#bm"');
    expect(code).toContain('kbz-page');
    expect(code).toContain('kbz-ack');
    expect(code).not.toMatch(/eval|createElement|\.src\s*=/);
    expect(() => new Function(code)).not.toThrow(); // syntaktisch gültig
  });
});

describe('Abbruch', () => {
  it('bereits abgebrochen', async () => {
    const ac = new AbortController();
    ac.abort();
    const r = await resolveSource('https://example.org/x', { signal: ac.signal, now: clock });
    expect(r).toEqual({ ok: false, error: 'Abgebrochen.' });
  });
  it('Abbruch während hängender Anfragen kehrt sofort zurück', async () => {
    const ac = new AbortController();
    const hang = ((_u: any, init?: RequestInit) =>
      new Promise((_r, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('a', 'AbortError'))))) as typeof fetch;
    const t0 = Date.now();
    const pr = resolveSource('https://example.org/x', { signal: ac.signal, fetchImpl: hang, timeoutMs: 8000, now: clock });
    setTimeout(() => ac.abort(), 50);
    const r = await pr;
    expect(r.ok).toBe(false);
    expect(Date.now() - t0).toBeLessThan(1500);
  });
  it('ohne Abbruch weiterhin normal', async () => {
    const r = await resolveSource('10.1038/nature12373', { now: clock, signal: new AbortController().signal, fetchImpl: fakeFetch([[/crossref/, fixture('crossref.json')]]) });
    expect(r.ok).toBe(true);
  });
});
