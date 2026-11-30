import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { addByLink, collectProblems, mockNetwork } from './helpers';

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const PAGES = ['index.html', 'hilfe.html', 'datenschutz.html', 'nutzungsbedingungen.html', 'impressum.html'];

async function axe(page: Page) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    // @ts-expect-error axe wird per evaluate injiziert
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } });
    if (!r.passes.some((p: any) => p.id === 'color-contrast')) throw new Error('axe: color-contrast wurde nicht geprüft');
    return r.violations.map((v: any) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n: any) => n.html.slice(0, 120) + ' :: ' + (n.any[0]?.message ?? '')) }));
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`axe (${scheme})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await mockNetwork(page);
    });

    for (const p of PAGES) {
      test(`${p} ohne Verstösse`, async ({ page }) => {
        const problems = collectProblems(page);
        await page.goto(p);
        await page.locator('main').waitFor();
        expect(await axe(page)).toEqual([]);
        expect(problems).toEqual([]);
      });
    }

    test('Ergebnis-Karte, Liste und Dialog ohne Verstösse (inkl. Hover)', async ({ page }) => {
      await page.goto('/');
      await addByLink(page, 'https://www.srf.ch/news/regional/aargau-solothurn/neue-velowege-in-baden');
      await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).hover();
      await page.waitForTimeout(350);
      expect(await axe(page)).toEqual([]);
      await page.getByRole('button', { name: 'Zum Quellenverzeichnis hinzufügen' }).click();
      await expect(page.locator('.entries li')).toHaveCount(1);
      await page.getByRole('button', { name: /Eintrag löschen/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect(await axe(page)).toEqual([]);
    });

    test('Deaktivierter Button (nur Fussnote) bleibt lesbar', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'Ohne Link erfassen' }).click();
      await page.getByLabel('Quellentyp').selectOption('gesetz');
      expect(await axe(page)).toEqual([]);
    });
  });
}
