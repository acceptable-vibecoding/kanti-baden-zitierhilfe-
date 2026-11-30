import { expect, test } from '@playwright/test';
import { addByLink, collectProblems, mockNetwork } from './helpers';

// Jede Eingabeart muss unter der Content-Security-Policy der gebauten Seite ihren Dienst erreichen.
const CASES: [string, string, RegExp][] = [
  ['DOI', '10.1038/nature12373', /api\.crossref\.org/],
  ['ISBN', '978-3-257-23016-1', /openlibrary\.org/],
  ['Wikipedia', 'https://de.wikipedia.org/wiki/Baden_AG', /de\.wikipedia\.org\/api\/rest_v1/],
  ['YouTube', 'https://youtu.be/dQw4w9WgXcQ?t=43', /noembed\.com/],
  ['Webseite', 'https://www.srf.ch/news/regional/aargau-solothurn/neue-velowege-in-baden', /api\.allorigins\.win/],
];

for (const [name, input, host] of CASES) {
  test(`${name}: Dienst wird unter CSP erreicht, Ergebnis erscheint`, async ({ page }) => {
    const mock = await mockNetwork(page);
    const problems = collectProblems(page);
    await page.goto('/');
    await addByLink(page, input);
    expect(mock.requests.some((u) => host.test(u)), mock.requests.join('\n')).toBe(true);
    await expect(page.locator('#cite-entry')).not.toBeEmpty();
    expect(problems).toEqual([]);
  });
}

test('Erster Dienst fällt aus (500): nächster Dienst liefert das Ergebnis', async ({ page }) => {
  await mockNetwork(page);
  await page.route('https://api.allorigins.win/**', (r) => r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: 'err' }));
  await page.goto('/');
  await addByLink(page, 'https://www.srf.ch/news/x');
  await expect(page.locator('#cite-entry')).toContainText('Klimabericht 2023'); // aus dem Microlink-Fallback
});
