import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { collectProblems, fillPerson, mockNetwork, startManual } from './helpers';

const DRAFT_KEY = 'kbz.v1.draft';
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

async function axe(page: Page) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    // @ts-expect-error axe wird per evaluate injiziert
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } });
    return r.violations.map((v: any) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n: any) => n.html.slice(0, 120) + ' :: ' + (n.any[0]?.message ?? '')) }));
  });
}

const dateInput = (page: Page, key: string) => page.locator(`.field[data-key="${key}"] .date-input`);
const dateMsg = (page: Page, key: string) => page.locator(`.field[data-key="${key}"] .date-msg`);

test.beforeEach(async ({ page }) => {
  await mockNetwork(page);
});

test.describe('Typ-Auswahl', () => {
  test('«Ohne Link erfassen» zeigt Suche und gruppierte Karten mit Beispiel', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Ohne Link erfassen' }).click();
    await expect(page.getByRole('heading', { name: 'Was möchtest du zitieren?' })).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Quellentyp suchen' })).toBeFocused();
    // Häufige zuerst
    const first = page.locator('.type-card').first();
    await expect(first).toContainText('Buch');
    await expect(first.locator('.type-ex')).toContainText('Sasse, Gwendolyn');
    await expect(page.locator('.type-group h3').first()).toHaveText('Häufig verwendet');
    expect(await page.locator('.type-card').count()).toBeGreaterThanOrEqual(30);
  });

  for (const [q, type] of [
    ['Zeitung', 'online-zeitung'],
    ['Artikel', 'zeitschriftenartikel'],
    ['YouTube', 'video'],
    ['ChatGPT', 'ki'],
    ['Gespräch', 'interview'],
    ['Gesetz', 'gesetz'],
    ['Foto', 'foto'],
  ] as const) {
    test(`Suche «${q}» findet ${type}`, async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'Ohne Link erfassen' }).click();
      await page.getByRole('searchbox').fill(q);
      await expect(page.locator(`.type-card[data-type="${type}"]`)).toBeVisible();
      await expect(page.locator('.type-card')).not.toHaveCount(30);
    });
  }

  test('Suche ohne Treffer, Enter wählt ersten Treffer, Typ ändern führt zurück', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Ohne Link erfassen' }).click();
    await page.getByRole('searchbox').fill('qqqzzz');
    await expect(page.locator('.chooser-empty')).toContainText('Nichts gefunden');
    await page.getByRole('button', { name: 'Alle Quellentypen anzeigen' }).click();
    await expect(page.locator('.type-card').first()).toBeVisible();
    await page.getByRole('searchbox').fill('podcast');
    await page.getByRole('searchbox').press('Enter');
    await expect(page.locator('.type-line')).toContainText('Podcast');
    await expect(page.getByRole('heading', { name: 'Quelle erfassen' })).toBeVisible();
    await page.getByRole('button', { name: 'Typ ändern' }).click();
    await expect(page.locator('.type-card.is-current')).toContainText('Podcast');
    await page.getByRole('button', { name: 'Zurück zum Formular' }).click();
    await expect(page.locator('.type-line')).toContainText('Podcast');
  });

  test('Tastatur: Pfeiltasten bewegen den Fokus, Enter wählt', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Ohne Link erfassen' }).click();
    await page.getByRole('searchbox').press('ArrowDown');
    await expect(page.locator('.type-card').first()).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.type-card').nth(1)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.type-card').nth(3)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.type-card').first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.type-line')).toContainText('Buch');
  });
});

test.describe('Datumsfeld', () => {
  test('parst nachsichtig und zeigt das Verstandene', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'webseite');
    const d = dateInput(page, 'published');
    const msg = dateMsg(page, 'published');
    const cases: [string, string][] = [
      ['12.3.2024', '→ 12.03.2024'],
      ['12.03.24', '→ 12.03.2024'],
      ['12/3/2024', '→ 12.03.2024'],
      ['2024-03-12', '→ 12.03.2024'],
      ['12. März 2024', '→ 12.03.2024'],
      ['März 2024', '→ 03.2024 (nur Monat und Jahr)'],
      ['3.2024', '→ 03.2024 (nur Monat und Jahr)'],
      ['2024', '→ nur Jahr: 2024'],
    ];
    for (const [input, out] of cases) {
      await d.fill(input);
      await expect(msg, input).toHaveText(out);
    }
    await d.fill('12.03.2024');
    await expect(page.locator('#cite-entry')).toContainText('12.03.2024');
  });

  test('Fehler erscheinen nach dem Verlassen, mit aria-invalid und deutscher Meldung', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'webseite');
    const d = dateInput(page, 'published');
    const msg = dateMsg(page, 'published');
    for (const [input, err] of [
      ['31.02.2024', /gibt es nicht/],
      ['12.13.2024', /Monat 13/],
      ['01.01.2999', /Zukunft/],
      ['hallo', /nicht als Datum/],
    ] as const) {
      await d.fill(input);
      await d.blur();
      await expect(msg, input).toHaveText(err);
      await expect(d).toHaveAttribute('aria-invalid', 'true');
      await expect(d).toHaveAccessibleDescription(err);
    }
    await d.fill('12.03.2024');
    await expect(d).toHaveAttribute('aria-invalid', 'false');
  });

  test('Kalender-Knopf: natives Datumsfeld füllt das Textfeld', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'webseite');
    await page.locator('.field[data-key="published"]').getByRole('button', { name: 'Kalender öffnen' }).click();
    await page.locator('.field[data-key="published"] .date-native').fill('2024-03-12');
    await expect(dateInput(page, 'published')).toHaveValue('12.03.2024');
    await expect(dateMsg(page, 'published')).toHaveText('→ 12.03.2024');
    await expect(page.locator('#cite-entry')).toContainText('12.03.2024');
  });

  test('«Heute» beim Abrufdatum', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'webseite');
    const today = await page.evaluate(() => {
      const n = new Date();
      return `${String(n.getDate()).padStart(2, '0')}.${String(n.getMonth() + 1).padStart(2, '0')}.${n.getFullYear()}`;
    });
    await dateInput(page, 'accessed').fill('01.01.2020');
    await page.locator('.field[data-key="accessed"]').getByRole('button', { name: 'Heute' }).click();
    await expect(dateInput(page, 'accessed')).toHaveValue(today);
    await expect(page.locator('#cite-entry')).toContainText(`abgerufen am ${today}`);
    // kein «Heute» beim Veröffentlichungsdatum
    await expect(page.locator('.field[data-key="published"]').getByRole('button', { name: 'Heute' })).toHaveCount(0);
  });

  test('Abrufdatum verlangt ein vollständiges Datum', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'webseite');
    await dateInput(page, 'accessed').fill('2024');
    await dateInput(page, 'accessed').blur();
    await expect(dateMsg(page, 'accessed')).toContainText('vollständiges Datum');
  });

  test('«Datum unbekannt (o.J.)» deaktiviert das Feld und setzt o.J.', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'webseite');
    await expect(page.locator('#cite-entry')).toContainText('[Titel]');
    const box = page.locator('.field[data-key="published"]').getByLabel('Datum unbekannt (o.J.)');
    await box.check();
    await expect(dateInput(page, 'published')).toBeDisabled();
    await expect(dateMsg(page, 'published')).toHaveText('→ o.J. (ohne Jahr)');
    await expect(page.locator('#cite-entry')).toContainText('o.J.');
    await box.uncheck();
    await expect(dateInput(page, 'published')).toBeEnabled();
    // Beim Abrufdatum gibt es die Option nicht
    await expect(page.locator('.field[data-key="accessed"]').getByLabel('Datum unbekannt (o.J.)')).toHaveCount(0);
  });

  test('Teildaten (nur Jahr) im Datenmodell', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'webseite');
    await fillPerson(page, 'authors', 'Muster, Max');
    await page.locator('.field[data-key="title"] input').fill('Titel');
    await page.locator('.field[data-key="url"] input').fill('https://example.org/a');
    await dateInput(page, 'published').fill('2019');
    await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('kbz.v1.list')!));
    expect(stored.items[0].data.published).toEqual({ year: 2019 });
    await expect(page.locator('.entries li .cite')).toContainText('Titel, 2019. https://example.org/a');
  });
});

test.describe('Formular', () => {
  test('Pflichtangaben zuerst, Fortschritt zählt herunter, Platzhalter in der Vorschau', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'zeitschriftenartikel');
    const progress = page.locator('.progress-text');
    await expect(progress).toHaveAttribute('aria-live', 'polite');
    await expect(progress).toHaveText('Noch 4 Pflichtangaben offen');
    await expect(page.locator('#cite-entry .ph').first()).toBeVisible();
    await expect(page.locator('#cite-entry')).toContainText('[Autor/-in]');
    await expect(page.locator('#cite-entry')).toContainText('[Titel]');
    // Optionale Felder stehen in einem eingeklappten Bereich
    const more = page.locator('details.optional');
    await expect(more.locator('summary')).toHaveText('Weitere Angaben (optional)');
    await expect(more).not.toHaveAttribute('open', '');
    await expect(page.locator('.field[data-key="pages"] input')).toBeHidden();
    // Reihenfolge: Autor/-in vor Titel
    const keys = await page.locator('.form-fields > .fields > .field').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.key));
    expect(keys.slice(0, 3)).toEqual(['authors', 'title', 'containerTitle']);

    await fillPerson(page, 'authors', 'Berni, Marcel');
    await expect(progress).toHaveText('Noch 3 Pflichtangaben offen');
    await page.locator('.field[data-key="title"] input').fill('The Forever War');
    await page.locator('.field[data-key="containerTitle"] input').fill('Journal of Contemporary History');
    await expect(progress).toHaveText('Noch 1 Pflichtangabe offen');
    await dateInput(page, 'published').fill('2020');
    await expect(progress).toHaveText('Alles Nötige ausgefüllt ✓');
    await expect(page.locator('#cite-entry .ph')).toHaveCount(0);
    await expect(page.locator('#cite-entry')).toContainText('Berni, Marcel: The Forever War, in: Journal of Contemporary History');
  });

  test('«Weitere Angaben» öffnet sich automatisch, wenn ein optionales Feld Daten hat', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'buch');
    await page.locator('details.optional summary').click();
    await page.locator('.field[data-key="subtitle"] input').fill('Ein Untertitel');
    await page.getByRole('button', { name: 'Typ ändern' }).click();
    await page.locator('.type-card[data-type="ebook"]').click();
    await expect(page.locator('details.optional')).toHaveAttribute('open', '');
    await expect(page.locator('.field[data-key="subtitle"] input')).toHaveValue('Ein Untertitel');
  });

  test('Platzhalter und Hinweise: Felder haben Beispiel und Eingabe-Attribute', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'buch');
    await expect(page.locator('.field[data-key="title"] input')).toHaveAttribute('placeholder', /Der Krieg gegen die Ukraine/);
    await expect(page.locator('.person-input')).toHaveAttribute('placeholder', /Sasse, Gwendolyn/);
    await expect(page.locator('.field[data-key="title"] input')).toHaveAttribute('autocomplete', 'off');
    await expect(page.locator('.field[data-key="title"] input')).toHaveAttribute('enterkeyhint', 'next');
    await expect(page.locator('#kw')).toHaveAttribute('enterkeyhint', 'next');
    await expect(page.locator('#pg')).not.toHaveAttribute('inputmode', /.*/);
    await expect(dateInput(page, 'published')).toHaveAttribute('inputmode', 'numeric');
    await page.locator('details.optional summary').click();
    await expect(page.locator('.field[data-key="edition"] input')).toHaveAttribute('inputmode', 'numeric');
    await changeToWeb(page);
    await expect(page.locator('.field[data-key="url"] input')).toHaveAttribute('inputmode', 'url');
    await expect(page.locator('.field[data-key="url"] input')).toHaveAttribute('autocapitalize', 'none');
    await expect(page.locator('.field[data-key="url"] input')).toHaveAttribute('spellcheck', 'false');
  });

  test('Kopieren: bei unvollständigen Angaben Rückfrage, bei vollständigen direkt', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/');
    await startManual(page, 'buch');
    await page.getByRole('button', { name: 'Eintrag kopieren' }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toContainText('Trotzdem kopieren?');
    await dlg.getByRole('button', { name: 'Zurück zum Formular' }).click();
    await expect(page.getByRole('button', { name: 'Eintrag kopieren' })).toHaveText('Eintrag kopieren');
    await page.getByRole('button', { name: 'Eintrag kopieren' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Trotzdem kopieren' }).click();
    await expect(page.getByRole('button', { name: /Kopiert/ }).first()).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('[Titel]');

    await fillPerson(page, 'authors', 'Muster, Max');
    await page.locator('.field[data-key="title"] input').fill('Mein Buch');
    await page.getByRole('button', { name: 'Fussnote kopieren' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await page.locator('#cite-foot').innerText());
  });

  test('Strg+Enter fügt hinzu (unvollständig: nach Bestätigung)', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'buch');
    await fillPerson(page, 'authors', 'Muster, Max');
    await page.locator('.field[data-key="title"] input').fill('Mein Buch');
    await page.locator('.field[data-key="title"] input').press('Control+Enter');
    await expect(page.locator('.entries li .cite')).toContainText('Muster, Max: Mein Buch');

    await startManual(page, 'buch');
    await page.locator('.field[data-key="title"] input').fill('Nur Titel');
    await page.locator('.field[data-key="title"] input').press('Control+Enter');
    await expect(page.getByRole('dialog')).toContainText('Autor/-in');
    await page.getByRole('dialog').getByRole('button', { name: 'Zurück zum Formular' }).click();
    await expect(page.locator('.entries li')).toHaveCount(1);
  });

  test('Typwechsel behält gemeinsame Werte', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'buch');
    await fillPerson(page, 'authors', 'Muster, Max');
    await page.locator('.field[data-key="title"] input').fill('Gemeinsamer Titel');
    await page.getByRole('button', { name: 'Typ ändern' }).click();
    await page.locator('.type-card[data-type="film"]').click();
    await expect(page.locator('.field[data-key="title"] input')).toHaveValue('Gemeinsamer Titel');
    await expect(page.locator('.field[data-key="authors"] .person-input')).toHaveValue('Muster, Max');
  });
});

async function changeToWeb(page: Page) {
  await page.getByRole('button', { name: 'Typ ändern' }).click();
  await page.locator('.type-card[data-type="webseite"]').click();
}

test.describe('Personen', () => {
  test('Namensformen werden verstanden und angezeigt', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'buch');
    const input = page.locator('.field[data-key="authors"] .person-input').first();
    const parsed = page.locator('.field[data-key="authors"] .person-parsed').first();
    await input.fill('Max Muster');
    await expect(parsed).toHaveText('Nachname: Muster · Vorname: Max');
    await input.fill('Muster, Max');
    await expect(parsed).toHaveText('Nachname: Muster · Vorname: Max');
    await input.fill('von der Leyen, Ursula');
    await expect(parsed).toHaveText('Nachname: von der Leyen · Vorname: Ursula');
    await expect(input).toHaveAccessibleDescription(/Nachname: von der Leyen/);
    await expect(page.locator('#cite-entry')).toContainText('von der Leyen, Ursula');
  });

  test('Einzelfelder bearbeiten und Organisation', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'buch');
    const row = page.locator('.field[data-key="authors"] .person-row').first();
    await row.getByLabel('Name', { exact: true }).fill('Max Muster');
    const toggle = row.locator('.person-actions button').first();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(row.getByLabel('Nachname')).toHaveValue('Muster');
    await row.getByLabel('Vorname').fill('Maximilian');
    await expect(row.locator('.person-input')).toHaveValue('Muster, Maximilian');
    await row.getByLabel('Organisation').check();
    await expect(row.locator('.person-parsed')).toContainText('Organisation:');
    await expect(row.getByLabel('Vorname')).toBeDisabled();
  });

  test('Enter fügt Person hinzu; Einfügen mehrerer Namen teilt auf', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'buch');
    const inputs = page.locator('.field[data-key="authors"] .person-input');
    await inputs.first().fill('Max Muster');
    await inputs.first().press('Enter');
    await expect(inputs).toHaveCount(2);
    await expect(inputs.nth(1)).toBeFocused();
    await inputs.nth(1).press('Enter'); // leer: keine weitere Zeile
    await expect(inputs).toHaveCount(2);

    // Einfügen: "A, B und C"
    await inputs.nth(1).evaluate((el) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', 'Anna Beispiel, Hans Weber und Eva Roth');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await expect(inputs).toHaveCount(4);
    await expect(inputs.nth(1)).toHaveValue('Beispiel, Anna');
    await expect(inputs.nth(3)).toHaveValue('Roth, Eva');
    await expect(page.locator('#cite-entry')).toContainText('Muster, Max/Beispiel, Anna/Weber, Hans/Roth, Eva');

    // mehrere Zeilen
    await page.getByRole('button', { name: 'Entfernen' }).first().click();
    await inputs.last().evaluate((el) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', 'Karl Meier\nLisa Frei');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await expect(inputs).toHaveCount(5);
  });

  test('Tippen von «A und B» teilt beim Verlassen auf', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'buch');
    const inputs = page.locator('.field[data-key="authors"] .person-input');
    await inputs.first().fill('Max Muster und Anna Beispiel');
    await inputs.first().blur();
    await expect(inputs).toHaveCount(2);
    await expect(inputs.nth(1)).toHaveValue('Beispiel, Anna');
  });
});

test.describe('ISBN im Buchformular', () => {
  test('füllt nur leere Felder', async ({ page }) => {
    const mock = await mockNetwork(page);
    await page.goto('/');
    await startManual(page, 'buch');
    await page.locator('.field[data-key="title"] input').fill('Mein eigener Titel');
    await page.getByLabel('ISBN eingeben und Angaben übernehmen').fill('978-3-257-23016-1');
    await page.getByRole('button', { name: 'Angaben übernehmen' }).click();
    await expect(page.locator('.isbn-note')).toContainText('Übernommen');
    expect(mock.requests.some((u) => /openlibrary\.org/.test(u))).toBe(true);
    await expect(page.locator('.field[data-key="title"] input')).toHaveValue('Mein eigener Titel');
    await expect(page.locator('.field[data-key="authors"] .person-input')).toHaveValue('Frisch, Max');
    await expect(page.locator('.field[data-key="publisher"] input')).toHaveValue('Diogenes');
    await expect(page.locator('.field[data-key="place"] input')).toHaveValue('Zürich');
    await expect(dateInput(page, 'published')).toHaveValue('1996');
    await expect(page.locator('#cite-entry')).toContainText('Frisch, Max: Mein eigener Titel');
    await expect(page.locator('.progress-text')).toHaveText('Alles Nötige ausgefüllt ✓');
  });

  test('ungültige ISBN und nur im Buchformular', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'buch');
    await page.getByLabel('ISBN eingeben und Angaben übernehmen').fill('123');
    await page.getByRole('button', { name: 'Angaben übernehmen' }).click();
    await expect(page.locator('.isbn-note')).not.toBeEmpty();
    await page.getByRole('button', { name: 'Typ ändern' }).click();
    await page.locator('.type-card[data-type="video"]').click();
    await expect(page.locator('.isbn-box')).toHaveCount(0);
  });
});

test.describe('Entwurf', () => {
  test('wird gespeichert, nach Reload angeboten und wiederhergestellt', async ({ page }) => {
    const problems = collectProblems(page);
    await page.goto('/');
    await startManual(page, 'buch');
    await fillPerson(page, 'authors', 'Muster, Max');
    await page.locator('.field[data-key="title"] input').fill('Entwurfstitel');
    await dateInput(page, 'published').fill('2001');
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toContain('Entwurfstitel');
    await page.reload();
    const box = page.locator('.restore');
    await expect(box).toContainText('Entwurf wiederherstellen?');
    await expect(box).toContainText('Entwurfstitel');
    await box.getByRole('button', { name: 'Wiederherstellen' }).click();
    await expect(page.locator('.field[data-key="title"] input')).toHaveValue('Entwurfstitel');
    await expect(page.locator('.field[data-key="authors"] .person-input')).toHaveValue('Muster, Max');
    await expect(dateInput(page, 'published')).toHaveValue('2001');
    await expect(page.locator('.restore')).toBeHidden();
    expect(problems).toEqual([]);
  });

  test('«Verwerfen» im Angebot und Hinzufügen löschen den Entwurf', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'buch');
    await page.locator('.field[data-key="title"] input').fill('Weg damit');
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).not.toBeNull();
    await page.reload();
    await page.locator('.restore').getByRole('button', { name: 'Verwerfen' }).click();
    expect(await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toBeNull();
    await page.reload();
    await expect(page.locator('.restore')).toBeHidden();

    await startManual(page, 'buch');
    await fillPerson(page, 'authors', 'Muster, Max');
    await page.locator('.field[data-key="title"] input').fill('Hinzufügen');
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).not.toBeNull();
    await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
    await expect(page.locator('.entries li')).toHaveCount(1);
    expect(await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toBeNull();

    // Verwerfen im Formular (mit Rückfrage)
    await startManual(page, 'buch');
    await page.locator('.field[data-key="title"] input').fill('Wieder weg');
    await page.getByRole('button', { name: 'Verwerfen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Verwerfen' }).click();
    await expect(page.locator('#result')).toBeHidden();
    expect(await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toBeNull();
  });

  test('kaputter Entwurf im Speicher wird ignoriert', async ({ page }) => {
    await page.addInitScript((k) => localStorage.setItem(k, '{{{kaputt'), DRAFT_KEY);
    const problems = collectProblems(page);
    await page.goto('/');
    await expect(page.locator('.restore')).toBeHidden();
    await startManual(page, 'buch');
    expect(problems).toEqual([]);
  });
});

test.describe('Telefon 390px', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('Formular ohne horizontales Scrollen, Vorschau-Leiste unten, aufklappbar', async ({ page }) => {
    await page.goto('/');
    await startManual(page, 'zeitschriftenartikel');
    await page.locator('details.optional summary').click();
    await fillPerson(page, 'authors', 'Anna Beispiel und Hans Weber');
    await page.locator('.field[data-key="title"] input').fill('Ein sehr langer Titel '.repeat(6));
    await page.locator('.field[data-key="url"] input').fill('https://example.org/' + 'sehr-langer-pfad-'.repeat(10));
    await page.locator('.field[data-key="authors"] .person-input').first().blur();
    const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(sw).toBeLessThanOrEqual(cw);

    const bar = page.locator('.preview');
    const box = (await bar.boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(844);
    expect(box.height).toBeLessThan(140);
    await expect(page.locator('#cite-foot')).toBeHidden();
    await page.getByRole('button', { name: 'Vorschau öffnen' }).click();
    await expect(page.locator('#cite-foot')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Vorschau schliessen' })).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('#cite-foot')).toBeHidden();

    // Das letzte Feld ist über der Leiste erreichbar
    await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).scrollIntoViewIfNeeded();
    const add = (await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).boundingBox())!;
    const bar2 = (await bar.boundingBox())!;
    expect(add.y + add.height).toBeLessThanOrEqual(bar2.y + 1);

    // Tippziele
    const small = await page.$$eval('#result button, #result input[type=text], #result summary', (els) =>
      els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => ({ t: (e.textContent || (e as HTMLInputElement).id).trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h < 40),
    );
    expect(small).toEqual([]);
  });

  test('Typ-Auswahl auf dem Telefon: eine Spalte, kein Überlauf', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Ohne Link erfassen' }).click();
    await expect(page.locator('.type-card').first()).toBeVisible();
    const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(sw).toBeLessThanOrEqual(cw);
    const a = (await page.locator('.type-card').nth(0).boundingBox())!;
    const b = (await page.locator('.type-card').nth(1).boundingBox())!;
    expect(Math.round(b.x)).toBe(Math.round(a.x)); // eine Spalte
    expect(Math.round(a.width)).toBeGreaterThan(300);
    await page.locator('.type-card[data-type="ki"]').tap();
    await expect(page.locator('.type-line')).toContainText('KI-Tool');
  });
});

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`axe Erfassen (${scheme})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
    });

    test('Typ-Auswahl', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'Ohne Link erfassen' }).click();
      expect(await axe(page)).toEqual([]);
      await page.getByRole('searchbox').fill('zeitung');
      expect(await axe(page)).toEqual([]);
    });

    test('Buchformular mit Platzhaltern, Fehlern, Personen und Datum', async ({ page }) => {
      await page.goto('/');
      await startManual(page, 'buch');
      expect(await axe(page)).toEqual([]);
      await dateInput(page, 'published').fill('31.02.2024');
      await dateInput(page, 'published').blur();
      await page.locator('.field[data-key="authors"]').getByRole('button', { name: 'Nachname/Vorname einzeln' }).click();
      await fillPerson(page, 'authors', 'Muster, Max');
      await page.locator('details.optional summary').click();
      expect(await axe(page)).toEqual([]);
    });

    test('Entwurf-Angebot und Dialog', async ({ page }) => {
      await page.goto('/');
      await startManual(page, 'buch');
      await page.locator('.field[data-key="title"] input').fill('X');
      await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).not.toBeNull();
      await page.reload();
      expect(await axe(page)).toEqual([]);
      await page.getByRole('button', { name: 'Wiederherstellen' }).click();
      await page.getByRole('button', { name: 'Eintrag kopieren' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect(await axe(page)).toEqual([]);
    });
  });
}
