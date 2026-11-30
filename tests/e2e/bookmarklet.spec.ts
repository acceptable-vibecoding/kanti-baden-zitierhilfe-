import { expect, test, type Page } from '@playwright/test';
import { mockNetwork } from './helpers';

const HTML = `<!doctype html><html><head><title>Testseite</title>
<meta property="og:title" content="Titel aus Lesezeichen"><meta property="og:site_name" content="Beispielzeitung">
<meta name="author" content="Erika Muster"><meta property="article:published_time" content="2025-02-03T10:00:00+01:00"></head><body><p>x</p></body></html>`;

/** Öffnet die App mit #bm und sendet aus einer zweiten Seite (Opener) die Nachricht – wie das Bookmarklet. */
async function openWithBm(page: Page, msg: unknown, targetOrigin = '*') {
  await page.goto('/');
  await page.goto('/index.html#bm');
  await page.evaluate(
    ([m, o]) => {
      window.postMessage(m, o as string);
    },
    [msg, targetOrigin],
  );
}

test.beforeEach(async ({ page }) => {
  await mockNetwork(page, { fail: true });
});

test('Gültige Bookmarklet-Nachricht aus Opener-Seite füllt das Ergebnis; Ack wird gesendet', async ({ context }) => {
  await mockNetwork(context, { fail: true });
  const opener = await context.newPage();
  await opener.goto('/hilfe.html'); // gleicher Origin wie die App, dient als "Quelle"
  await opener.evaluate(() => {
    (window as any).acks = 0;
    window.addEventListener('message', (e) => {
      if (e.data?.type === 'kbz-ack') (window as any).acks++;
    });
  });
  const popup = opener.waitForEvent('popup');
  await opener.evaluate(() => {
    (window as any).w = window.open('/index.html#bm', '_blank');
  });
  const app = await popup;
  await app.waitForLoadState();
  await opener.evaluate(
    (html) => {
      const w = (window as any).w as Window;
      const msg = { type: 'kbz-page', v: 1, url: 'https://www.example.ch/artikel?utm_source=x&id=7', html };
      (window as any).t = setInterval(() => w.postMessage(msg, location.origin), 100);
    },
    HTML,
  );
  await expect(app.locator('#cite-entry')).toContainText('Titel aus Lesezeichen');
  await expect(app.locator('#cite-entry')).toContainText('Muster, Erika');
  await expect(app.locator('#cite-entry')).toContainText('https://www.example.ch/artikel?id=7');
  await expect(app.locator('#cite-entry')).toContainText('03.02.2025');
  await expect.poll(() => opener.evaluate(() => (window as any).acks)).toBeGreaterThan(0);
  expect(app.url()).not.toContain('#bm');
});

test.describe('bösartige Nachrichten', () => {
  const bad: [string, unknown][] = [
    ['falscher Typ', { type: 'evil', v: 1, url: 'https://a.ch/', html: HTML }],
    ['falsche Version', { type: 'kbz-page', v: 2, url: 'https://a.ch/', html: HTML }],
    ['javascript-URL', { type: 'kbz-page', v: 1, url: 'javascript:alert(1)', html: HTML }],
    ['data-URL', { type: 'kbz-page', v: 1, url: 'data:text/html,x', html: HTML }],
    ['zu grosses HTML', { type: 'kbz-page', v: 1, url: 'https://a.ch/', html: 'x'.repeat(1_600_000) }],
    ['kein String', { type: 'kbz-page', v: 1, url: 'https://a.ch/', html: { a: 1 } }],
    ['Array', [1, 2, 3]],
    ['null', null],
    ['String', 'kbz-page'],
  ];
  for (const [name, msg] of bad) {
    test(`wird ignoriert: ${name}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await openWithBm(page, msg);
      await page.waitForTimeout(300);
      await expect(page.locator('#result')).toBeHidden();
      await expect(page.locator('.status')).toContainText('Warte auf die Seite');
      expect(errors).toEqual([]);
    });
  }

  test('Skript-Tags im Titel werden als Text angezeigt, nicht ausgeführt', async ({ page }) => {
    const evil = `<html><head><title>x</title><meta property="og:title" content="&lt;img src=x onerror=window.__pwned=1&gt;&lt;script&gt;window.__pwned=1&lt;/script&gt;Titel"></head><body><script>window.__pwned=1</script><img src=x onerror="window.__pwned=1"></body></html>`;
    await openWithBm(page, { type: 'kbz-page', v: 1, url: 'https://evil.example/a', html: evil });
    await expect(page.locator('#cite-entry')).toBeVisible();
    await expect(page.locator('#cite-entry')).toContainText('Titel');
    expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
    await expect(page.locator('#result img, #result script, #result b')).toHaveCount(0);
    // Markup wird nie als HTML interpretiert (höchstens als Text angezeigt oder entfernt)
    expect(await page.locator('#cite-entry').innerHTML()).not.toMatch(/<(img|script)/i);
  });

  test('Skript-Tag-Titel in der Liste bleibt Text', async ({ page }) => {
    const evil = `<html><head><meta property="og:title" content="&lt;b&gt;fett&lt;/b&gt; &lt;script&gt;window.__pwned=1&lt;/script&gt;"></head></html>`;
    await openWithBm(page, { type: 'kbz-page', v: 1, url: 'https://evil.example/b', html: evil });
    await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
    await expect(page.locator('.entries li .cite')).toContainText('fett');
    await expect(page.locator('.entries b, .entries script')).toHaveCount(0);
    expect(await page.locator('.entries').innerHTML()).not.toMatch(/<(b|script)>/i);
    expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
  });
});
