import { expect, test } from '@playwright/test';
import { addByLink, changeType, fillPerson, LIST_KEY, mockNetwork, startManual } from './helpers';

const SRF = 'https://www.srf.ch/news/regional/aargau-solothurn/neue-velowege-in-baden';

test.beforeEach(async ({ page }) => {
  await mockNetwork(page);
});

test('Vollständiger Ablauf: Link → Ergebnis → bearbeiten → kopieren → Liste → Reload → bearbeiten → löschen → alle löschen', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await addByLink(page, SRF + '?x=1&utm_source=newsletter');

  const entry = page.locator('#cite-entry');
  await expect(entry).toContainText('Neue Velowege in Baden');
  await expect(entry).toContainText('in: SRF News, 12.03.2024');
  // Tracking-Parameter weg, normaler Parameter bleibt
  await expect(entry).toContainText(SRF + '?x=1, abgerufen am');
  await expect(entry).not.toContainText('utm_source');

  // Feld bearbeiten -> Vorschau aktualisiert sich
  await page.getByLabel('Titel', { exact: false }).first().fill('Neuer Titel');
  await expect(entry).toContainText('Neuer Titel, in: SRF News');

  // Kopieren
  const previewEntry = await entry.innerText();
  await page.getByRole('button', { name: 'Eintrag kopieren' }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(previewEntry);
  await page.getByRole('button', { name: 'Fussnote kopieren' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await page.locator('#cite-foot').innerText());

  // Hinzufügen: gespeicherter Eintrag == Vorschau
  await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
  const li = page.locator('.entries li').first();
  await expect(li.locator('.cite')).toHaveText(previewEntry);
  const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), LIST_KEY);
  expect(stored.items[0].data.url).toBe(SRF + '?x=1');

  // Reload: bleibt erhalten
  await page.reload();
  await expect(page.locator('.entries li .cite')).toHaveText(previewEntry);

  // Aus der Liste bearbeiten
  await page.getByRole('button', { name: /Eintrag bearbeiten/ }).click();
  await expect(page.getByRole('heading', { name: 'Eintrag bearbeiten' })).toBeVisible();
  await page.getByLabel('Titel', { exact: false }).first().fill('Geänderter Titel');
  await page.getByRole('button', { name: 'Änderung speichern' }).click();
  await expect(page.locator('.entries li')).toHaveCount(1);
  await expect(page.locator('.entries li .cite')).toContainText('Geänderter Titel');

  // Löschen (Dialog)
  await page.getByRole('button', { name: /Eintrag löschen/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(page.locator('.entries li')).toHaveCount(0);

  // Alle löschen
  await addByLink(page, SRF);
  await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
  await addByLink(page, 'https://www.nzz.ch/schweiz/anderer-artikel-ld.1');
  await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
  await page.getByRole('button', { name: 'Alle löschen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Alle löschen' }).click();
  await expect(page.locator('.entries li')).toHaveCount(0);
});

test('Vorschau und Liste stimmen bei verschiedenen URL-Formen exakt überein', async ({ page }) => {
  await page.goto('/');
  const urls = [
    SRF + '?x=1',
    SRF + '?x=1&fbclid=abc#anker',
    SRF + '/?a=b&utm_medium=x&c=d',
    'https://www.srf.ch/news/x?x=1&x=2',
  ];
  for (const [i, u] of urls.entries()) {
    await addByLink(page, u);
    const preview = await page.locator('#cite-entry').innerText();
    // Nutzer:in ändert die URL im Formular von Hand (z. B. mit Tracking-Rest)
    if (i === 1) {
      await page.locator('.field[data-key="url"] input').fill(SRF + '?x=1&utm_source=foo ');
      await expect(page.locator('#cite-entry')).toContainText('?x=1, abgerufen am'); // Tracking-Rest wird auch hier entfernt
    }
    const preview2 = await page.locator('#cite-entry').innerText();
    await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
    const rows = await page.locator('.entries li .cite').allInnerTexts();
    expect(rows, u).toContain(i === 1 ? preview2 : preview);
    // Bei Duplikaten (gleiche Quelle) bleibt ein Dialog stehen -> bestätigen
    if (await page.getByRole('dialog').count()) await page.getByRole('dialog').getByRole('button', { name: 'Ersetzen' }).click();
  }
});

test('Duplikat: Dialog, Ersetzen ersetzt, Abbrechen behält', async ({ page }) => {
  await page.goto('/');
  await addByLink(page, SRF);
  await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
  await expect(page.locator('.entries li')).toHaveCount(1);

  await addByLink(page, SRF + '?utm_source=x');
  await page.getByLabel('Titel', { exact: false }).first().fill('Zweite Fassung');
  await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toContainText('bereits im Quellenverzeichnis');
  await dlg.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.locator('.entries li')).toHaveCount(1);
  await expect(page.locator('.entries li .cite')).not.toContainText('Zweite Fassung');

  await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ersetzen' }).click();
  await expect(page.locator('.entries li')).toHaveCount(1);
  await expect(page.locator('.entries li .cite')).toContainText('Zweite Fassung');
});

test('?q= Parameter startet die Suche', async ({ page }) => {
  await page.goto('/?q=' + encodeURIComponent(SRF));
  await expect(page.locator('#cite-entry')).toContainText('Neue Velowege in Baden');
  await expect(page.getByLabel('Link, DOI oder ISBN einfügen')).toHaveValue(SRF);
});

test('?q= mit Müll zeigt Fehlermeldung, kein Absturz', async ({ page }) => {
  await page.goto('/?q=' + encodeURIComponent('<script>alert(1)</script> kein link'));
  await expect(page.locator('.msg-error')).toContainText('nicht wie ein Link');
  await expect(page.locator('script', { hasText: 'alert(1)' })).toHaveCount(0);
});

test('Typwechsel behält gemeinsame Felder', async ({ page }) => {
  await page.goto('/');
  await addByLink(page, SRF);
  await expect(page.locator('.type-line')).toContainText('Zeitungsartikel online');
  await changeType(page, 'blog');
  await expect(page.locator('.field[data-key="title"] input')).toHaveValue('Neue Velowege in Baden: Stadt investiert Millionen');
  await expect(page.locator('.field[data-key="url"] input')).toHaveValue(SRF);
  await expect(page.locator('.field[data-key="authors"] .person-fam').first()).toHaveValue('Beispiel');
  await changeType(page, 'buch');
  await expect(page.locator('.type-line')).toContainText('Buch');
  await expect(page.locator('.field[data-key="title"] input')).toHaveValue('Neue Velowege in Baden: Stadt investiert Millionen');
  await expect(page.locator('.field[data-key="authors"] .person-fam').first()).toHaveValue('Beispiel');
  await expect(page.locator('#cite-entry')).toContainText('Beispiel, Anna/Beispiel, Bruno: Neue Velowege');
});

test('Abbrechen während des Ladens', async ({ context }) => {
  await context.unroute(/.*/).catch(() => {});
  const p2 = await context.newPage();
  await mockNetwork(p2, { delayMs: 15_000 });
  await p2.goto('/');
  await p2.getByLabel('Link, DOI oder ISBN einfügen').fill(SRF);
  await p2.getByRole('button', { name: 'Zitat erstellen' }).click();
  await expect(p2.getByRole('button', { name: 'Zitat erstellen' })).toBeDisabled();
  await p2.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(p2.locator('.status')).toContainText('Abgebrochen');
  await expect(p2.getByRole('button', { name: 'Zitat erstellen' })).toBeEnabled();
  await expect(p2.locator('#result')).toBeHidden();
  await p2.waitForTimeout(500);
  // später eintreffende Antwort darf kein Ergebnis mehr zeigen
  await expect(p2.locator('#result')).toBeHidden();
});

test('Alle Dienste scheitern: Teilergebnis mit hilfreicher Meldung, Formular nutzbar', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await mockNetwork(page, { fail: true });
  await page.goto('/');
  await addByLink(page, SRF);
  await expect(page.locator('.warnings')).toContainText('nicht automatisch gelesen');
  await expect(page.locator('#cite-entry')).toContainText(SRF);
  await page.locator('.field[data-key="title"] input').fill('Von Hand');
  await expect(page.locator('#cite-entry')).toContainText('Von Hand');
  await ctx.close();
});

const TYPES = [
  'webseite', 'wikipedia', 'online-zeitung', 'online-lexikon', 'blog', 'social-media', 'video', 'podcast', 'tv-sendung', 'bild',
  'buch', 'ebook', 'sammelband', 'sammelband-beitrag', 'zeitschriftenartikel', 'zeitungsartikel', 'lexikonartikel', 'hochschulschrift',
  'foto', 'foto-agentur', 'grafik', 'musikalbum', 'lied', 'radiobeitrag', 'film', 'serie', 'game', 'ki', 'mail', 'interview', 'gesetz',
];

test('Manuelle Erfassung: jeder Quellentyp ergibt Vorschau und (ausser Gesetz) Listeneintrag', async ({ page }) => {
  test.setTimeout(90_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/');
  await startManual(page, 'webseite');
  for (const t of TYPES) {
    await changeType(page, t);
    // «Weitere Angaben» öffnen, damit alle Felder erreichbar sind
    const more = page.locator('details.optional');
    if (await more.count()) await more.evaluate((d) => ((d as HTMLDetailsElement).open = true));
    // alle sichtbaren Textfelder mit Beispielwerten füllen (Personen, Titel, …)
    const texts = page.locator('#result .form-fields input[type="text"]:not([inputmode="numeric"]):not(.person-fam):not(.person-giv):not(.date-input), #result .form-fields textarea');
    const n = await texts.count();
    for (let i = 0; i < n; i++) {
      const el = texts.nth(i);
      if (!(await el.isEditable())) continue;
      const key = await el.evaluate((e) => (e.closest('[data-key]') as HTMLElement | null)?.dataset.key ?? '');
      await el.fill(key === 'url' ? 'https://example.org/' + t : (await el.getAttribute('class'))?.includes('person-input') ? 'Max Muster' : `Test ${t} ${key || i}`);
    }
    const cite = await page.locator('#cite-foot').innerText();
    expect(cite.length, t).toBeGreaterThan(3);
    if (t === 'gesetz') {
      await expect(page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' })).toBeDisabled();
    }
  }
  expect(problems).toEqual([]);
  // Buch einmal wirklich speichern
  await changeType(page, 'buch');
  await page.locator('.field[data-key="title"] input').fill('Mein Buch');
  await fillPerson(page, 'authors', 'Muster, Max');
  await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
  await expect(page.locator('.entries li .cite')).toContainText('Muster, Max: Mein Buch');
});
