import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveSource, ERR_ABORTED } from '../src/metadata';
import { parseOpenLibrary } from '../src/metadata/resolvers/books';
import { withBudget } from '../src/metadata/util';
import { fixture, NOW, clock } from './helpers';

const json = (n: string) => JSON.parse(fixture(n));
const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const NO_DATE = 'Das Veröffentlichungsdatum des Videos konnte nicht ermittelt werden – bitte beim Video nachsehen.';
const PAGE_PROXY = /allorigins|microlink|codetabs/;

describe('OpenLibrary publish_places', () => {
  it('nimmt den ersten Eintrag aus publish_places als Ort', () => {
    const s = parseOpenLibrary(json('openlibrary-places.json'), '9783257230161', NOW)!;
    expect(s.place).toBe('Frankfurt am Main');
    expect(s.publisher).toBe('Diogenes');
  });
  it('ohne publish_places bleibt der Ort leer', () => {
    const d = json('openlibrary.json');
    delete d['ISBN:9783257230161'].publish_places;
    expect(parseOpenLibrary(d, '9783257230161', NOW)!.place).toBeUndefined();
  });
});

describe('withBudget', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  it('liefert das Ergebnis, wenn die Arbeit rechtzeitig fertig ist', async () => {
    const p = withBudget(1000, 'fallback', async () => 'work');
    expect(await p).toBe('work');
  });
  it('liefert den Fallback nach Ablauf und bricht die Arbeit ab', async () => {
    let seen: AbortSignal | undefined;
    const p = withBudget(1000, 'fallback', (signal) => {
      seen = signal;
      return new Promise<string>(() => undefined);
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(await p).toBe('fallback');
    expect(seen?.aborted).toBe(true);
  });
  it('bricht die Arbeit ab, wenn der Aufrufer abbricht', async () => {
    const parent = new AbortController();
    const p = withBudget(6000, 'fallback', (signal) => new Promise<string>((_, rej) => signal.addEventListener('abort', () => rej(new Error('x')))), parent.signal);
    await vi.advanceTimersByTimeAsync(10);
    parent.abort();
    expect(await p).toBe('fallback');
  });
});

describe('Video: Datums-Ergänzung mit 6-s-Budget', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  /** Seiten-Proxys antworten erst nach 60 s – außer `fast` (sofort). oEmbed ist immer schnell. */
  function slowFetch(stats: { aborted: number; calls: number }, fast?: (url: string) => Response) {
    return (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (/noembed\.com/.test(url)) return new Response(fixture('noembed-youtube.json'));
      if (PAGE_PROXY.test(url)) {
        stats.calls++;
        if (fast) return fast(url);
        return new Promise<Response>((resolve, reject) => {
          const t = setTimeout(() => resolve(new Response('<html>' + 'x'.repeat(300) + '</html>')), 60_000);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(t);
            stats.aborted++;
            reject(new DOMException('Aborted', 'AbortError'));
          }, { once: true });
        });
      }
      throw new TypeError('network down: ' + url);
    }) as typeof fetch;
  }

  it('bricht die Seite nach 6 s ab, behält oEmbed und setzt die Datumswarnung', async () => {
    const stats = { aborted: 0, calls: 0 };
    let done = false;
    const p = resolveSource(YT, { now: clock, fetchImpl: slowFetch(stats), timeoutMs: 8000 }).then((r) => {
      done = true;
      return r;
    });
    await vi.advanceTimersByTimeAsync(5999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const r = await p;
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.source.title).toContain('Rick Astley');
    expect(r.source.platform).toBe('YouTube');
    expect(r.source.published).toBeUndefined();
    expect(r.source.warnings).toContain(NO_DATE);
    expect(stats.calls).toBeGreaterThan(0);
    expect(stats.aborted).toBe(stats.calls);
  });

  it('liefert das Datum, wenn die Seite rechtzeitig antwortet', async () => {
    const stats = { aborted: 0, calls: 0 };
    const micro = JSON.stringify({ status: 'success', data: { title: 'Rick Astley', date: '2009-10-25T00:00:00Z', publisher: 'YouTube' } });
    const r = await resolveSource(YT, {
      now: clock,
      timeoutMs: 8000,
      fetchImpl: slowFetch(stats, (url) => (/microlink/.test(url) ? new Response(micro) : new Response('', { status: 500 }))),
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.source.published?.year).toBe(2009);
    expect(r.source.warnings).not.toContain(NO_DATE);
  });

  it('ein Abbruch durch die UI beendet die Seitenabfrage sofort', async () => {
    const stats = { aborted: 0, calls: 0 };
    const ac = new AbortController();
    const p = resolveSource(YT, { now: clock, fetchImpl: slowFetch(stats), timeoutMs: 8000, signal: ac.signal });
    await vi.advanceTimersByTimeAsync(1000);
    ac.abort();
    const r = await p;
    expect(r).toEqual({ ok: false, error: ERR_ABORTED });
    expect(stats.aborted).toBeGreaterThan(0);
  });
});
