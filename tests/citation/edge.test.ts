import { describe, expect, it } from 'vitest';
import {
  FIELDS_BY_TYPE,
  formatEntry,
  formatFootnote,
  formatPages,
  sortEntries,
  suggestKeyword,
  socialTitleFromText,
  toCitationType,
} from '../../src/citation';
import type { CitationData, CitationType } from '../../src/citation';

const ACC = { year: 2025, month: 3, day: 5 };
const book = (over: Partial<CitationData> = {}): CitationData => ({
  authors: [{ family: 'Muster', given: 'Max' }],
  title: 'Ein Buch',
  subtitle: 'Mit Untertitel',
  place: 'Zürich',
  publisher: 'NZZ Libro',
  published: { year: 2003 },
  ...over,
});

describe('Autoren', () => {
  it('1 Autor', () => {
    expect(formatEntry(book(), 'buch').text).toBe('Muster, Max: Ein Buch. Mit Untertitel, Zürich: NZZ Libro, 2003.');
  });
  it('2 Autoren mit /', () => {
    const r = formatEntry(book({ authors: [{ family: 'A', given: 'Anna' }, { family: 'B', given: 'Bert' }] }), 'buch');
    expect(r.text.startsWith('A, Anna/B, Bert: ')).toBe(true);
    expect(formatFootnote(book({ authors: [{ family: 'A', given: 'Anna' }, { family: 'B', given: 'Bert' }] }), 'buch', { keyword: 'Buch' }).text).toBe('A/B: Buch (2003).');
  });
  it('4 Autoren: alle werden genannt (kein et al.)', () => {
    const authors = ['A', 'B', 'C', 'D'].map((f) => ({ family: f, given: `${f}x` }));
    expect(formatEntry(book({ authors }), 'buch').text.startsWith('A, Ax/B, Bx/C, Cx/D, Dx: ')).toBe(true);
    expect(formatFootnote(book({ authors }), 'buch', { keyword: 'Buch' }).text).toBe('A/B/C/D: Buch (2003).');
  });
  it('Organisation als Autor bleibt unverändert', () => {
    const r = formatEntry(book({ authors: [{ family: 'Unicef', isOrganization: true }] }), 'buch');
    expect(r.text.startsWith('Unicef: Ein Buch')).toBe(true);
  });
  it('Autor ohne Vorname', () => {
    expect(formatEntry(book({ authors: [{ family: 'Plato' }] }), 'buch').text.startsWith('Plato: ')).toBe(true);
  });
  it('Umlaute bleiben erhalten', () => {
    const r = formatEntry(book({ authors: [{ family: 'Dürrenmatt', given: 'Friedrich' }], title: 'Die Physiker' , subtitle: undefined }), 'buch');
    expect(r.text).toBe('Dürrenmatt, Friedrich: Die Physiker. Zürich: NZZ Libro, 2003.');
  });
  it('Autor fehlt: Eintrag beginnt mit dem Titel, Fussnote mit Titel, Warnung', () => {
    const r = formatEntry(book({ authors: [] }), 'buch');
    expect(r.text).toBe('Ein Buch. Mit Untertitel, Zürich: NZZ Libro, 2003.');
    expect(r.warnings.join(' ')).toMatch(/Autor/);
    expect(formatFootnote(book({ authors: [] }), 'buch', { pages: '5' }).text).toBe('Ein Buch. Mit Untertitel (2003), S. 5.');
  });
});

describe('Fehlende Angaben', () => {
  it('o.J. und o.O.', () => {
    const r = formatEntry(book({ place: undefined, published: undefined }), 'buch');
    expect(r.text).toBe('Muster, Max: Ein Buch. Mit Untertitel, o.O.: NZZ Libro, o.J.');
    expect(r.warnings.length).toBe(2);
    expect(formatFootnote(book({ published: undefined }), 'buch', { keyword: 'Buch' }).text).toBe('Muster: Buch (o.J.).');
  });
  it('Webseite ohne Datum: o.J. mit Warnung', () => {
    const r = formatEntry(
      { authors: [{ family: 'Slat', given: 'Boyan' }], title: 'T', url: 'https://x.ch/', accessed: ACC },
      'webseite',
    );
    expect(r.text).toBe('Slat, Boyan: T, o.J. https://x.ch/, abgerufen am 05.03.2025.');
    expect(r.warnings.join(' ')).toMatch(/o\.J\./);
  });
  it('Webseite ohne Autor und ohne Site-Namen', () => {
    const r = formatEntry({ title: 'Nur Titel', published: { day: 1, month: 2, year: 2020 }, url: 'https://x.ch', accessed: ACC }, 'webseite');
    expect(r.text).toBe('Nur Titel, 01.02.2020. https://x.ch, abgerufen am 05.03.2025.');
  });
  it('Webseite ohne URL: Warnung, kein Abrufdatum', () => {
    const r = formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'T', published: { year: 2020, month: 1, day: 2 } }, 'webseite');
    expect(r.text).toBe('A, B: T, 02.01.2020.');
    expect(r.warnings.join(' ')).toMatch(/URL/);
  });
  it('Teildatum: nur Jahr / Monat+Jahr', () => {
    const base = { authors: [{ family: 'A', given: 'B' }], title: 'T', url: 'u', accessed: ACC };
    expect(formatFootnote({ ...base, published: { year: 2020 } }, 'webseite', { keyword: 'T' }).text).toBe('A: T, 2020.');
    expect(formatFootnote({ ...base, published: { year: 2020, month: 3 } }, 'webseite', { keyword: 'T' }).text).toBe('A: T, 03.2020.');
  });
  it('Leeres Objekt wirft nicht', () => {
    for (const t of Object.keys(FIELDS_BY_TYPE) as CitationType[]) {
      expect(() => formatEntry({}, t)).not.toThrow();
      expect(() => formatFootnote({}, t)).not.toThrow();
    }
  });
});

describe('Auflage', () => {
  it('1. Auflage wird weggelassen, ab 2. angegeben', () => {
    expect(formatEntry(book({ edition: '1' }), 'buch').text).not.toMatch(/Auflage/);
    expect(formatEntry(book({ edition: '1. Auflage' }), 'buch').text).not.toMatch(/Auflage/);
    expect(formatEntry(book({ edition: '3' }), 'buch').text).toMatch(/2003 \(3\. Auflage\)\.$/);
    expect(formatEntry(book({ edition: '2nd ed.' }), 'buch').text).toMatch(/\(2\. Auflage\)/);
  });
});

describe('Interpunktion', () => {
  it('Titel auf "?" : kein "?."', () => {
    const r = formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'Wer bin ich?', subtitle: 'Und wenn ja, wie viele?', place: 'X', publisher: 'Y', published: { year: 2010 } }, 'buch');
    expect(r.text).toBe('A, B: Wer bin ich? Und wenn ja, wie viele?, X: Y, 2010.');
  });
  it('Fussnote deren letztes Element auf "?" endet: nur ein Satzzeichen', () => {
    const r = formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'Wer bin ich?', containerTitle: 'Zeit?', published: { year: 2000, month: 1, day: 1 } }, 'zeitungsartikel');
    expect(r.text).toBe('A, B: Wer bin ich?, in: Zeit?, 01.01.2000.');
    const r2 = formatEntry({ title: 'Was nun?', published: { year: 2000 }, authors: [] }, 'buch');
    expect(r2.text).not.toMatch(/\?\.$/);
  });
  it('Titel endet auf Punkt: keine Doppelpunkte', () => {
    const r = formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'Titel.', subtitle: 'Sub.', place: 'X', publisher: 'Y', published: { year: 2010 } }, 'buch');
    expect(r.text).toBe('A, B: Titel. Sub, X: Y, 2010.');
    const z = formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'Titel.', containerTitle: 'Zeitung', published: { year: 2010, month: 1, day: 1 } }, 'zeitungsartikel');
    expect(z.text).toBe('A, B: Titel, in: Zeitung, 01.01.2010.');
  });
  it('Titel auf "!" und Ellipse', () => {
    const r = formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'Halt!', published: { year: 2000, month: 1, day: 1 }, url: 'u', accessed: ACC }, 'video');
    expect(r.text).toBe('A, B: Halt!, 01.01.2000. u, abgerufen am 05.03.2025.');
  });
  it('Whitespace-Müll wird bereinigt', () => {
    const r = formatEntry({ authors: [{ family: '  Muster ', given: '\n Max  ' }], title: '  Ein   \t Buch\n', place: ' Bern ', publisher: 'Verlag ​', published: { year: 1999 } }, 'buch');
    expect(r.text).toBe('Muster, Max: Ein Buch. Bern: Verlag, 1999.');
  });
  it('immer genau ein Schlusspunkt', () => {
    for (const t of Object.keys(FIELDS_BY_TYPE) as CitationType[]) {
      const e = formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'T' }, t).text;
      const f = formatFootnote({ authors: [{ family: 'A', given: 'B' }], title: 'T' }, t).text;
      for (const s of t === 'gesetz' ? [] : [e, f]) {
        expect(s).toMatch(/[.?!…]$/);
        expect(s).not.toMatch(/\.\.$|\?\.$|!\.$/);
      }
    }
  });
  it('sehr langer Titel bleibt vollständig', () => {
    const long = 'Wort '.repeat(80).trim();
    const r = formatEntry(book({ title: long, subtitle: undefined }), 'buch');
    expect(r.text).toContain(long);
    expect(suggestKeyword(long)).toBe('Wort');
  });
});

describe('Seitenangaben', () => {
  it.each([
    ['24', 'S. 24'],
    ['S. 24', 'S. 24'],
    ['S.24-26', 'S. 24-26'],
    ['24 – 26', 'S. 24-26'],
    ['24–26', 'S. 24-26'],
    ['pp. 24-26', 'S. 24-26'],
    ['24f', 'S. 24f.'],
    ['24 f.', 'S. 24f.'],
    ['24ff', 'S. 24ff.'],
    ['24-24', 'S. 24'],
    ['Abs. 2', 'Abs. 2'],
    ['Kapitel 3', 'Kapitel 3'],
    ['', ''],
    ['  ', ''],
  ])('%s -> %s', (inp, out) => {
    expect(formatPages(inp)).toBe(out);
  });
  it('in Fussnote ohne Seiten fällt ", S." weg; Web-Typen ignorieren Seiten', () => {
    expect(formatFootnote(book(), 'buch', { keyword: 'Buch' }).text).toBe('Muster: Buch (2003).');
    expect(formatFootnote({ authors: [{ family: 'A' }], title: 'T', published: { year: 2000, month: 1, day: 1 } }, 'blog', { keyword: 'T', pages: '5' }).text).toBe('A: T, 01.01.2000.');
  });
  it('Sammelband-Beitrag ohne Seiten: Warnung', () => {
    const r = formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'T', containerTitle: 'C', editors: [{ family: 'H', given: 'I' }], place: 'P', publisher: 'V', published: { year: 2000 } }, 'sammelband-beitrag');
    expect(r.text).toBe('A, B: T, in: H, I (Hg.): C. P: V, 2000.');
    expect(r.warnings.join(' ')).toMatch(/Seiten/);
  });
});

describe('Zeitschrift online / KI / Social / Bild', () => {
  it('Zeitschrift online: DOI und URL', () => {
    const r = formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'T', containerTitle: 'J', volume: '3', issue: '2', published: { year: 2019 }, pages: '1-9', doi: 'https://doi.org/10.1/x', url: 'https://u', accessed: ACC }, 'zeitschriftenartikel');
    expect(r.text).toBe('A, B: T, in: J 3, Nr. 2 (2019), S. 1-9. DOI: 10.1/x. https://u, abgerufen am 05.03.2025.');
  });
  it('Zeitschrift ohne Band und Nummer', () => {
    const r = formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'T', containerTitle: 'J', published: { year: 2019 } }, 'zeitschriftenartikel');
    expect(r.text).toBe('A, B: T, in: J (2019).');
  });
  it('KI: Version nur als Zahl, Prompt mit Anführungszeichen und Zeilenumbrüchen', () => {
    const r = formatEntry({ aiName: 'ChatGPT', aiVersion: '4o', prompt: '"Erkläre\n  mir X"', communicationDate: { year: 2025, month: 1, day: 2 }, usage: 'Als Inspiration verwendet' }, 'ki');
    expect(r.text).toBe('ChatGPT (Version 4o): «Erkläre mir X», 02.01.2025. Als Inspiration verwendet.');
    expect(formatFootnote({ aiName: 'ChatGPT', prompt: 'Kurzer Prompt?', communicationDate: { year: 2025, month: 1, day: 2 } }, 'ki').text).toBe('ChatGPT: «Kurzer Prompt?», 02.01.2025.');
  });
  it('Social Media ohne Titel: erste Wörter + «…»', () => {
    expect(socialTitleFromText('eins zwei drei vier fünf sechs sieben acht neun zehn')).toBe('eins zwei drei vier fünf sechs sieben acht «…»');
    const r = formatEntry({ authors: [{ family: 'X', given: 'Y' }], account: '@xy', postText: 'Hallo Welt wie geht es euch heute allen gut', platform: 'Instagram', published: { year: 2024, month: 9, day: 1 }, url: 'u', accessed: ACC }, 'social-media');
    expect(r.text).toBe('X, Y [@xy]: Hallo Welt wie geht es euch heute allen «…», Instagram, 01.09.2024. u, abgerufen am 05.03.2025.');
  });
  it('Bild: Abbildungsnummer, ohne Fotograf', () => {
    const r = formatEntry({ title: 'Rheinfall', published: { year: 2012, month: 8, day: 10 }, url: 'u', accessed: ACC }, 'bild', { figureNumber: 3 });
    expect(r.text).toBe('Abb. 3: Rheinfall, 10.08.2012. u, abgerufen am 05.03.2025.');
    expect(formatFootnote({ title: 'Rheinfall', published: { year: 2012, month: 8, day: 10 } }, 'bild', { figureNumber: 3 }).text).toBe('Abb. 3: Rheinfall, 10.08.2012.');
  });
  it('Podcast und Film mit fehlenden Angaben', () => {
    expect(formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'T', containerTitle: 'P', published: { year: 2024, month: 5, day: 24 } }, 'podcast').text).toBe('A, B: T, in: P. 24.05.2024.');
    expect(formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'Shrek', published: { year: 2001 } }, 'film').text).toBe('A, B: Shrek. 2001.');
  });
});

describe('HTML-Version', () => {
  it('escaped &, <, >, Anführungszeichen', () => {
    const r = formatEntry(book({ title: 'A & B <i>"x"</i>', subtitle: undefined }), 'buch');
    expect(r.text).toContain('A & B <i>"x"</i>');
    expect(r.html).toContain('A &amp; B &lt;i&gt;&quot;x&quot;&lt;/i&gt;');
    expect(r.html).not.toContain('<i>');
  });
  it('URL mit & wird escaped', () => {
    const r = formatEntry({ title: 'T', url: 'https://x.ch/?a=1&b=2', published: { year: 2000, month: 1, day: 1 }, accessed: ACC }, 'webseite');
    expect(r.html).toContain('?a=1&amp;b=2');
  });
});

describe('suggestKeyword', () => {
  it.each([
    ['Moria, die Katastrophe mit Ansage', 'Moria'],
    ['Cowboy-Kitsch', 'Cowboy-Kitsch'],
    ['Der hungrigen KI gehen die Daten aus', 'KI'],
    ['Die Bestie auf dem Drachenthron', 'Bestie'],
    ['Meine perfekt versteckte Depression', 'Depression'],
    ['The Forever War', 'Forever'],
    ['Ein Buch', 'Buch'],
    ['6 Traitorous Cold War Spies', 'Traitorous'],
    ['Hi, I’m a Marvel…and I’m a DC: Wolverine (Deadpool) and Watchmen', 'Marvel'],
    ['«Frag!EconDesk»', 'Frag'],
    ['Der die das', 'Der'],
    ['', ''],
  ])('%s -> %s', (title, kw) => {
    expect(suggestKeyword(title)).toBe(kw);
  });
});

describe('sortEntries', () => {
  it('alphabetisch, de-CH, ohne Gross-/Kleinschreibung und Akzente', () => {
    const list = ['Zick, T: x.', 'Äpfel, A: x.', 'della Bella, A: x.', 'Adamson, A: x.', 'Öztürk, O: x.', 'Obama, B: x.', '«Quote» Titel.', 'Pest, in: Wikipedia.'];
    expect(sortEntries(list)).toEqual([
      'Adamson, A: x.',
      'Äpfel, A: x.',
      'della Bella, A: x.',
      'Obama, B: x.',
      'Öztürk, O: x.',
      'Pest, in: Wikipedia.',
      '«Quote» Titel.',
      'Zick, T: x.',
    ]);
  });
  it('akzeptiert CitationOutput und Selector; mutiert nicht', () => {
    const a = formatEntry(book({ authors: [{ family: 'Zorn', given: 'Z' }] }), 'buch');
    const b = formatEntry(book({ authors: [{ family: 'Aebi', given: 'A' }] }), 'buch');
    const input = [a, b];
    expect(sortEntries(input).map((e) => e.text.slice(0, 4))).toEqual(['Aebi', 'Zorn']);
    expect(input[0]).toBe(a);
    expect(sortEntries([{ t: 'b' }, { t: 'a' }], (e) => e.t)).toEqual([{ t: 'a' }, { t: 'b' }]);
  });
  it('Zahlen vor Buchstaben; gleiche Schlüssel stabil', () => {
    expect(sortEntries(['B: x.', '6 Spies, x.', 'b: y.'])).toEqual(['6 Spies, x.', 'B: x.', 'b: y.']);
  });
});

describe('FIELDS_BY_TYPE & Typ-Mapping', () => {
  it('jeder Typ hat Felder mit Label und mindestens einem Pflichtfeld', () => {
    for (const [t, fields] of Object.entries(FIELDS_BY_TYPE)) {
      expect(fields.length, t).toBeGreaterThan(0);
      expect(fields.some((f) => f.required), t).toBe(true);
      for (const f of fields) expect(f.label.length).toBeGreaterThan(0);
    }
  });
  it('SourceType-Mapping', () => {
    expect(toCitationType('andere')).toBe('webseite');
    expect(toCitationType('buch')).toBe('buch');
    expect(toCitationType('sammelband-beitrag')).toBe('sammelband-beitrag');
    expect(toCitationType(undefined)).toBe('webseite');
  });
  it('data.type wird verwendet, wenn kein Typ übergeben', () => {
    expect(formatEntry({ ...book(), type: 'buch' }).text).toMatch(/^Muster, Max: Ein Buch/);
  });
});

describe('suggestKeyword ignoriert Autorennamen (Regression: YouTube "Rick Astley - Never Gonna …")', () => {
  it('überspringt Namen des Kanals/Autors', () => {
    const authors = [{ family: 'Astley', given: 'Rick' }];
    expect(suggestKeyword('Rick Astley - Never Gonna Give You Up (Official Video)')).toBe('Rick');
    expect(suggestKeyword('Rick Astley - Never Gonna Give You Up (Official Video)', authors)).toBe('Never');
  });
  it('fällt auf den Namen zurück, wenn nichts anderes bleibt', () => {
    expect(suggestKeyword('Astley', [{ family: 'Astley' }])).toBe('Astley');
  });
  it('Fussnote nutzt den Autor-Filter', () => {
    const r = formatFootnote({ type: 'video', title: 'Rick Astley - Never Gonna Give You Up', authors: [{ family: 'Astley', given: 'Rick' }] } as any, 'video' as any);
    expect(r.text).toContain('Never');
    expect(r.text).not.toContain('Astley: Rick');
  });
});
