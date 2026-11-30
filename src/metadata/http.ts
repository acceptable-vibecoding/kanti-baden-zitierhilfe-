import type { Ctx } from './util';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** fetch mit Timeout (AbortController). Wirft bei Netzfehler, Timeout oder Nicht-2xx. */
export async function fetchText(
  ctx: Ctx,
  url: string,
  opts: { headers?: Record<string, string>; timeoutMs?: number; maxChars?: number } = {},
): Promise<string> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? ctx.timeoutMs);
  const onAbort = () => ac.abort();
  if (ctx.signal?.aborted) ac.abort();
  else ctx.signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await ctx.fetchImpl(url, {
      signal: ac.signal,
      headers: opts.headers,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'follow',
    });
    if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}`);
    const text = await res.text();
    return opts.maxChars ? text.slice(0, opts.maxChars) : text;
  } finally {
    clearTimeout(timer);
    ctx.signal?.removeEventListener('abort', onAbort);
  }
}

export async function fetchJson<T = any>(
  ctx: Ctx,
  url: string,
  opts: { headers?: Record<string, string>; timeoutMs?: number } = {},
): Promise<T> {
  const t = await fetchText(ctx, url, opts);
  return JSON.parse(t) as T;
}
