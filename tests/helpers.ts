import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
export const fixture = (name: string) => readFileSync(join(dir, 'fixtures', name), 'utf8');
export const NOW = new Date(2025, 0, 15, 12, 0, 0); // 15.01.2025
export const clock = () => NOW;

type Route = [RegExp, string | { status: number; body?: string } | (() => never)];

/** Erzeugt ein fetch, das nach URL-Mustern antwortet; alles andere -> Netzwerkfehler. */
export function fakeFetch(routes: Route[]): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    for (const [re, resp] of routes) {
      if (re.test(url)) {
        if (typeof resp === 'function') return resp();
        const r = typeof resp === 'string' ? { status: 200, body: resp } : resp;
        return new Response(r.body ?? '', { status: r.status });
      }
    }
    throw new TypeError('network down: ' + url);
  }) as typeof fetch;
}
