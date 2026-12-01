import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BrowserContext, Page, Route } from '@playwright/test';

const dir = dirname(fileURLToPath(import.meta.url));
export const fx = (name: string) => readFileSync(join(dir, '..', 'fixtures', name), 'utf8');

export interface Mock {
  /** Alle abgefangenen externen Anfragen (URL). */
  requests: string[];
}

export interface MockOptions {
  /** true: alle externen Dienste scheitern (Netzwerkfehler). */
  fail?: boolean;
  /** Verzögerung (ms) für Seiten-Proxys, z. B. um Abbrechen zu testen. */
  delayMs?: number;
}

const CORS = { 'access-control-allow-origin': '*' };

/**
 * Ersetzt alle externen Dienste durch Fixtures (deterministisch, ohne Netz).
 * Lokale Anfragen (localhost) laufen normal durch.
 */
export async function mockNetwork(target: Page | BrowserContext, opts: MockOptions = {}): Promise<Mock> {
  const mock: Mock = { requests: [] };
  await target.route(/^https?:\/\/(?!localhost[:/])/, async (route: Route) => {
    const url = route.request().url();
    mock.requests.push(url);
    if (opts.fail) return route.abort('failed');
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
    const json = (body: string) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body });
    const html = (body: string) => route.fulfill({ status: 200, headers: CORS, contentType: 'text/html; charset=utf-8', body });
    const decoded = decodeURIComponent(url);
    if (url.startsWith('https://api.allorigins.win/raw')) {
      if (/srf\.ch/.test(decoded)) return html(fx('srf-article.html'));
      if (/nzz\.ch/.test(decoded)) return html(fx('nzz-article.html'));
      if (/blog/.test(decoded)) return html(fx('blog-plain.html'));
      if (/doi|nature|scholar/.test(decoded)) return html(fx('scholarly.html'));
      return html(fx('blog-plain.html'));
    }
    if (url.startsWith('https://api.crossref.org/works/')) return json(fx('crossref.json'));
    if (url.startsWith('https://openlibrary.org/api/books')) return json(fx('openlibrary.json'));
    if (/wikipedia\.org\/api\/rest_v1\/page\/summary/.test(url)) return json(fx('wikipedia-summary.json'));
    if (url.startsWith('https://noembed.com/')) return json(fx('noembed-youtube.json'));
    if (url.startsWith('https://www.youtube.com/oembed')) return json(fx('youtube-oembed.json'));
    if (url.startsWith('https://api.microlink.io/')) return json(fx('microlink.json'));
    return route.fulfill({ status: 404, headers: CORS, body: 'not mocked' });
  });
  return mock;
}

/** Sammelt Konsolenfehler, Seitenfehler und CSP-Verletzungen. */
export function collectProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push('console: ' + m.text());
  });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => {
    // Absichtlich abgebrochene/blockierte Anfragen der Tests nicht melden
    if (!/ERR_ABORTED|ERR_FAILED/.test(r.failure()?.errorText ?? '')) problems.push('requestfailed: ' + r.url());
  });
  return problems;
}

export const LIST_KEY = 'kbz.v1.list';

export async function addByLink(page: Page, link: string): Promise<void> {
  await page.getByLabel('Link, DOI oder ISBN einfügen').fill(link);
  await page.getByRole('button', { name: 'Zitat erstellen' }).click();
  await page.locator('#result-h').waitFor();
  await page.waitForFunction(() => !!document.querySelector('#cite-foot')?.textContent); // Vorschau wird im nächsten Frame befüllt (auf dem Telefon eingeklappt)
}

/** Manuelle Erfassung starten und einen Quellentyp aus der Auswahl wählen. */
export async function startManual(page: Page, type: string): Promise<void> {
  await page.getByRole('button', { name: 'Ohne Link erfassen' }).click();
  await page.locator(`.type-card[data-type="${type}"]`).click();
  await page.waitForFunction(() => !!document.querySelector('#cite-foot')?.textContent);
}

/** Quellentyp im geöffneten Formular über «Typ ändern» wechseln. */
export async function changeType(page: Page, type: string): Promise<void> {
  await page.getByRole('button', { name: 'Typ ändern' }).click();
  await page.locator(`.type-card[data-type="${type}"]`).click();
  await page.waitForFunction(() => !!document.querySelector('#cite-foot')?.textContent);
}

/** Name der ersten Person eines Personenfelds eintragen. */
export async function fillPerson(page: Page, key: string, name: string, index = 0): Promise<void> {
  await page.locator(`.field[data-key="${key}"] .person-input`).nth(index).fill(name);
}
