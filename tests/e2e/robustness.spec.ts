import { expect, test } from '@playwright/test';
import { addByLink, collectProblems, LIST_KEY, mockNetwork, startManual } from './helpers';

const SRF = 'https://www.srf.ch/news/regional/aargau-solothurn/neue-velowege-in-baden';

test('localStorage nicht verfügbar (wirft): App funktioniert, Hinweis erscheint', async ({ page }) => {
  await mockNetwork(page);
  await page.addInitScript(() => {
    const thrower = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    Object.defineProperty(window, 'localStorage', { get: thrower });
  });
  const problems = collectProblems(page);
  await page.goto('/');
  await addByLink(page, SRF);
  await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
  await expect(page.locator('.entries li')).toHaveCount(1);
  await expect(page.locator('.list-panel')).toContainText('erlaubt kein Speichern');
  await page.getByRole('button', { name: /Eintrag bearbeiten/ }).click();
  await page.getByRole('button', { name: 'Änderung speichern' }).click();
  await expect(page.locator('.entries li')).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('setItem wirft (Speicher voll): Hinweis, Liste bleibt im Speicher', async ({ page }) => {
  await mockNetwork(page);
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('quota', 'QuotaExceededError');
    };
  });
  await page.goto('/');
  await addByLink(page, SRF);
  await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
  await expect(page.locator('.entries li')).toHaveCount(1);
  await expect(page.locator('.list-panel')).toContainText('erlaubt kein Speichern');
});

for (const [name, raw] of [
  ['kein JSON', '{{{ not json'],
  ['falsche Version', JSON.stringify({ v: 99, items: [] })],
  ['items kein Array', JSON.stringify({ v: 1, items: 'x' })],
  ['null', 'null'],
  ['Einträge mit falschen Typen', JSON.stringify({ v: 1, items: [null, 5, 'x', { id: 1 }, { id: 'a', type: 'unbekannt', data: {} }, { id: 'b', type: 'buch', data: [] }] })],
] as const) {
  test(`kaputtes localStorage (${name}): App startet leer und speichert wieder`, async ({ page }) => {
    await mockNetwork(page);
    await page.addInitScript(([k, v]) => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem(k!, v!);
      }
    }, [LIST_KEY, raw]);
    const problems = collectProblems(page);
    await page.goto('/');
    await expect(page.locator('.entries li')).toHaveCount(0);
    await addByLink(page, SRF);
    await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
    await expect(page.locator('.entries li')).toHaveCount(1);
    await page.reload();
    await expect(page.locator('.entries li')).toHaveCount(1);
    expect(problems).toEqual([]);
  });
}

test('Eintrag mit fehlenden Feldern im Speicher lässt die Seite nicht abstürzen', async ({ page }) => {
  await mockNetwork(page);
  const items = [
    { id: 'a', type: 'buch', data: {}, added: 1 },
    { id: 'b', type: 'online-zeitung', data: { authors: 'kein array', published: 'x', url: 5 }, added: 2 },
    { id: 'c', type: 'webseite', data: { authors: [null, { family: 7 }], title: { x: 1 } }, added: 3 },
  ];
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [LIST_KEY, JSON.stringify({ v: 1, items })]);
  const problems = collectProblems(page);
  await page.goto('/');
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator(".entries li")).not.toHaveCount(0);
  expect(problems).toEqual([]);
});

test('Offline: klare deutsche Meldung, manuelle Erfassung funktioniert weiter', async ({ page, context }) => {
  await page.goto('/');
  await context.setOffline(true);
  await page.getByLabel('Link, DOI oder ISBN einfügen').fill(SRF);
  await page.getByRole('button', { name: 'Zitat erstellen' }).click();
  await page.locator('#result-h').waitFor();
  await expect(page.locator('.warnings')).toContainText(/nicht automatisch gelesen|nicht erreichbar|Internet/i);
  await expect(page.locator('.warnings')).toContainText('Bitte');
  // DOI offline
  await page.getByLabel('Link, DOI oder ISBN einfügen').fill('10.1038/nature12373');
  await page.getByRole('button', { name: 'Zitat erstellen' }).click();
  await expect(page.locator('.warnings')).toContainText(/keine Daten gefunden|nicht erreichbar/);
  // Manuell
  await page.getByRole('button', { name: 'Verwerfen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Verwerfen' }).click();
  await startManual(page, 'buch');
  await page.locator('.field[data-key="title"] input').fill('Offline-Buch');
  await expect(page.locator('#cite-entry')).toContainText('Offline-Buch');
  await page.locator('.field[data-key="authors"] .person-input').first().fill('Muster');
  await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
  await expect(page.locator('.entries li')).toHaveCount(1);
  await context.setOffline(false);
});

test('Tastatur: Link eingeben, Enter, Tab bis zum Hinzufügen, Enter; Dialog per Esc/Tab', async ({ page }) => {
  await mockNetwork(page);
  await page.goto('/');
  await page.keyboard.press('Tab'); // Skip-Link
  await expect(page.getByRole('link', { name: 'Zum Inhalt springen' })).toBeFocused();
  await page.getByLabel('Link, DOI oder ISBN einfügen').focus();
  await page.keyboard.type(SRF);
  await page.keyboard.press('Enter');
  await expect(page.locator('#result-h')).toBeFocused(); // Fokus springt zum Ergebnis
  const add = page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' });
  for (let i = 0; i < 80 && !(await add.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(add).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.entries li')).toHaveCount(1);
  await expect(page.getByLabel('Link, DOI oder ISBN einfügen')).toBeFocused();
  // Löschen per Tastatur: Dialog fokussiert "Abbrechen", Esc schliesst
  const del = page.getByRole('button', { name: /Eintrag löschen/ });
  await del.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.entries li')).toHaveCount(1);
  // Alle interaktiven Elemente haben sichtbaren Fokus
  await page.getByLabel('Link, DOI oder ISBN einfügen').focus();
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(outline).not.toBe('none');
});

test('Ungültige Eingaben: verständliche Fehlermeldungen, kein Absturz', async ({ page }) => {
  await mockNetwork(page);
  const problems = collectProblems(page);
  await page.goto('/');
  const cases: [string, RegExp][] = [
    ['', /einen Link/],
    ['   ', /einen Link/],
    ['mailto:a@b.ch', /nicht unterstützt/],
    ['ftp://x.ch/f', /nicht unterstützt/],
    ['javascript:alert(1)', /nicht unterstützt/],
    ['hallo welt', /nicht wie ein Link/],
    ['http://localhost:8080/x', /lokale|nicht wie ein Link/],
    ['9780140328722', /ISBN ist ungültig/],
  ];
  for (const [input, re] of cases) {
    await page.getByLabel('Link, DOI oder ISBN einfügen').fill(input);
    await page.getByRole('button', { name: 'Zitat erstellen' }).click();
    await expect(page.locator('.msg-error'), input).toContainText(re);
  }
  // 5000 Zeichen eingefügt: wird gekürzt/abgelehnt, Seite reagiert weiter
  await page.getByLabel('Link, DOI oder ISBN einfügen').fill('x'.repeat(5000));
  await page.getByRole('button', { name: 'Zitat erstellen' }).click();
  await expect(page.locator('.msg-error')).toBeVisible();
  // Mehrere Links: erster wird verwendet, mit Hinweis
  await page.getByLabel('Link, DOI oder ISBN einfügen').fill(SRF + ' https://www.nzz.ch/schweiz/x-ld.1');
  await page.getByRole('button', { name: 'Zitat erstellen' }).click();
  await page.locator('#result-h').waitFor();
  await expect(page.locator('.warnings')).toContainText('mehrere Links');
  expect(problems).toEqual([]);
});
