import { describe, expect, it } from 'vitest';
import { formatEntry, formatFootnote, type CitationData } from '../../src/citation';
import { sameOrganisation } from '../../src/citation/formatters';

const ACC = { year: 2026, month: 11, day: 30 };
const WARN = 'Kein Autor angegeben – Eintrag beginnt mit dem Titel (Regel 3.2)';
const srf = (over: Partial<CitationData> = {}): CitationData => ({
  authors: [{ family: 'SRF', isOrganization: true }],
  title: 'Neuer Bundesrat gewählt',
  containerTitle: 'Schweizer Radio und Fernsehen (SRF)',
  published: { year: 2026, month: 11, day: 12 },
  url: 'https://www.srf.ch/news/schweiz/x',
  accessed: ACC,
  ...over,
});

describe('Organisation als Autor gleich Website/Publikation', () => {
  it('online-zeitung: Autor entfällt (Regel 3.2), mit Warnung', () => {
    const e = formatEntry(srf(), 'online-zeitung');
    expect(e.text).toBe(
      'Neuer Bundesrat gewählt, in: Schweizer Radio und Fernsehen (SRF), 12.11.2026. https://www.srf.ch/news/schweiz/x, abgerufen am 30.11.2026.',
    );
    expect(e.warnings).toContain(WARN);
    const f = formatFootnote(srf(), 'online-zeitung');
    expect(f.text).toBe('Neuer Bundesrat gewählt, in: Schweizer Radio und Fernsehen (SRF), 12.11.2026.');
    expect(f.warnings).toContain(WARN);
  });
  it('webseite/blog/online-lexikon analog', () => {
    for (const t of ['webseite', 'blog', 'online-lexikon'] as const) {
      const e = formatEntry(srf(), t);
      expect(e.text.startsWith('Neuer Bundesrat gewählt, in: ')).toBe(true);
      expect(e.text).not.toMatch(/^SRF/);
    }
  });
  it('Gross-/Kleinschreibung und Klammern', () => {
    expect(formatEntry(srf({ authors: [{ family: 'srf', isOrganization: true }] }), 'online-zeitung').text).toMatch(/^Neuer/);
    expect(formatEntry(srf({ authors: [{ family: 'Schweizer Radio und Fernsehen SRF', isOrganization: true }] }), 'online-zeitung').text).toMatch(/^Neuer/);
  });
  it('echte Autorin bleibt, Organisation neben Person bleibt unberührt', () => {
    const e = formatEntry(srf({ authors: [{ family: 'Muster', given: 'Anna' }] }), 'online-zeitung');
    expect(e.text.startsWith('Muster, Anna: Neuer Bundesrat gewählt, in: ')).toBe(true);
    expect(e.warnings).not.toContain(WARN);
    const o = formatEntry(srf({ authors: [{ family: 'Bundesamt für Statistik', isOrganization: true }] }), 'online-zeitung');
    expect(o.text.startsWith('Bundesamt für Statistik: ')).toBe(true);
  });
  it('sameOrganisation', () => {
    expect(sameOrganisation('NZZ', 'Neue Zürcher Zeitung')).toBe(true);
    expect(sameOrganisation('SRF', 'SRF News')).toBe(true);
    expect(sameOrganisation('BAG', 'Bundesamt für Statistik')).toBe(false);
    expect(sameOrganisation('Der Spiegel', 'Spiegel Online')).toBe(false);
  });
});
