import { expect, test } from '@playwright/test';
import { addByLink, collectProblems, mockNetwork } from './helpers';

const PAGES = ['index.html', 'hilfe.html', 'datenschutz.html', 'nutzungsbedingungen.html', 'impressum.html'];

for (const p of PAGES) {
  test(`${p}: lädt ohne Konsolenfehler/CSP-Verletzung, mit Titel, h1 und Navigation`, async ({ page }) => {
    const problems = collectProblems(page);
    page.on('console', (m) => {
      if (/content security policy|refused to/i.test(m.text())) problems.push('CSP: ' + m.text());
    });
    await page.goto(p);
    await expect(page.locator('main h1').first()).toBeVisible();
    await expect(page).toHaveTitle(/.{5,}/);
    await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', /de/);
    expect(problems).toEqual([]);
  });
}

test('Alle internen Links und Seiten-Anker lösen auf', async ({ page, request }) => {
  const seen = new Set<string>();
  for (const p of PAGES) {
    await page.goto(p);
    await page.locator('main').waitFor();
    const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href')!));
    for (const href of hrefs) {
      if (/^(https?:|javascript:|mailto:)/i.test(href)) {
        if (/^https?:/i.test(href)) {
          const rel = await page.$$eval(`a[href="${href}"]`, (as) => as.map((a) => a.getAttribute('rel') ?? ''));
          for (const r of rel) expect(r, `${p}: ${href}`).toContain('noopener');
        }
        continue;
      }
      if (href.startsWith('#')) {
        if (href.length > 1) await expect(page.locator(href), `${p} ${href}`).toHaveCount(1);
        continue;
      }
      const [path, hash] = href.split('#');
      const url = new URL(path!, page.url()).pathname;
      if (!seen.has(url)) {
        seen.add(url);
        const res = await request.get(url);
        expect(res.status(), `${p} -> ${href}`).toBe(200);
      }
      if (hash) {
        await page.goto(path!);
        await expect(page.locator('#' + hash), `${p} -> ${href}`).toHaveCount(1);
      }
    }
  }
  expect(seen.size).toBeGreaterThanOrEqual(5);
});

for (const p of PAGES) {
  test(`${p}: Telefon 390px ohne horizontales Scrollen`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    const page = await ctx.newPage();
    await mockNetwork(page);
    await page.goto(p);
    await page.locator('main').waitFor();
    if (p === 'index.html') {
      await addByLink(page, 'https://www.srf.ch/news/regional/aargau-solothurn/neue-velowege-in-baden/' + 'sehr-langer-pfad-'.repeat(8));
      await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
      await page.getByRole('button', { name: 'Ohne Link erfassen' }).click();
      await page.locator('#type-select').selectOption('sammelband-beitrag');
    }
    const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(sw, `scrollWidth ${sw} > ${cw}`).toBeLessThanOrEqual(cw);
    // Tippziele >= 44px (Buttons, Links in Navigation)
    const small = await page.$$eval('button, nav a, input[type=text], select', (els) =>
      els
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .map((e) => ({ t: (e.textContent || (e as HTMLInputElement).id || e.tagName).trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) }))
        .filter((x) => x.h < 40 && x.h > 0),
    );
    // Inline-Textbuttons im Hinweistext (.hint .btn-text) sind bewusst klein
    expect(small.filter((s) => !/Ohne Link|ohne Link/.test(s.t))).toEqual([]);
    await ctx.close();
  });
}

test('Dunkelmodus rendert (Hintergrund dunkel, Text hell) auf allen Seiten', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const p of PAGES) {
    await page.goto(p);
    const [bg, fg] = await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.body).color]);
    expect(bg, p).toBe('rgb(18, 18, 18)');
    expect(fg, p).toBe('rgb(242, 242, 242)');
  }
});

test('Hilfe-Seite zeigt das Bookmarklet mit sicherem javascript:-Link ohne eval', async ({ page }) => {
  await page.goto('hilfe.html');
  const href = await page.locator('a.bookmarklet').getAttribute('href');
  expect(href).toMatch(/^javascript:/);
  const code = decodeURIComponent(href!.slice('javascript:'.length));
  expect(code).not.toMatch(/\beval\b|new Function|importScripts|\.src\s*=/);
  expect(code).toContain('kbz-page');
});
