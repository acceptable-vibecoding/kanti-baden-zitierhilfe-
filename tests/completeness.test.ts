import { describe, expect, it } from 'vitest';
import { FIELDS_BY_TYPE } from '../src/citation';
import { buildPreview, missingFields, splitPlaceholders } from '../src/ui/completeness';
import { searchTypes } from '../src/ui/type-data';

const base = { type: 'buch' as const, specs: FIELDS_BY_TYPE.buch, unknown: new Set<string>(), keyword: '', pages: '', figureNumber: 1 };

describe('Vorschau mit Platzhaltern', () => {
  it('leeres Buch zeigt Platzhalter und zählt Pflichtangaben', () => {
    const pv = buildPreview({ ...base, data: { authors: [{ family: '' }] } });
    expect(pv.missing.map((s) => s.key)).toEqual(['authors', 'title']);
    expect(pv.entry).toContain('[Autor/-in]');
    expect(pv.entry).toContain('[Titel]');
    expect(pv.foot).toContain('[Stichwort]');
  });
  it('vollständig: keine Platzhalter', () => {
    const pv = buildPreview({ ...base, data: { authors: [{ family: 'Muster', given: 'Max' }], title: 'Mein Buch' }, keyword: 'Buch' });
    expect(pv.missing).toEqual([]);
    expect(pv.placeholders).toEqual([]);
    expect(pv.entry).toContain('Muster, Max: Mein Buch');
  });
  it('fehlendes Pflichtdatum wird zum Platzhalter, o.J. nicht', () => {
    const specs = FIELDS_BY_TYPE.zeitungsartikel;
    const data = { authors: [{ family: 'Zick', given: 'Tobias' }], title: 'Moria', containerTitle: 'Tages-Anzeiger' };
    const pv = buildPreview({ ...base, type: 'zeitungsartikel', specs, data });
    expect(pv.entry).toContain('[Erscheinungsdatum]');
    expect(pv.entry).not.toMatch(/1111/);
    const ok = buildPreview({ ...base, type: 'zeitungsartikel', specs, data, unknown: new Set(['published']) });
    expect(ok.missing).toEqual([]);
    expect(ok.entry).toContain('o.J.');
  });
  it('missingFields: Datum mit Jahr zählt als ausgefüllt', () => {
    expect(missingFields(FIELDS_BY_TYPE.film, { published: { year: 2001 } }, new Set()).map((s) => s.key)).not.toContain('published');
  });
  it('splitPlaceholders', () => {
    expect(splitPlaceholders('A [Titel] B', ['[Titel]'])).toEqual([
      { text: 'A ', ph: false },
      { text: '[Titel]', ph: true },
      { text: ' B', ph: false },
    ]);
  });
});

describe('Quellentyp-Suche', () => {
  it.each([
    ['Zeitung', 'online-zeitung'],
    ['Artikel', 'zeitschriftenartikel'],
    ['YouTube', 'video'],
    ['ChatGPT', 'ki'],
    ['Gespräch', 'interview'],
    ['gesetz', 'gesetz'],
    ['Foto', 'foto'],
    ['Instagram', 'social-media'],
    ['Roman', 'buch'],
  ])('%s findet %s', (q, type) => {
    expect(searchTypes(q).map((m) => m.type)).toContain(type);
  });
  it('leere und sinnlose Suche', () => {
    expect(searchTypes('')).toEqual([]);
    expect(searchTypes('qqqqzzz')).toEqual([]);
  });
});
