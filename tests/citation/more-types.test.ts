import { describe, expect, it } from 'vitest';
import {
  ENTRY_NOT_IN_LIST,
  FIELDS_BY_TYPE,
  TYPE_GROUPS,
  TYPE_LABELS,
  formatEntry,
  formatFootnote,
} from '../../src/citation';
import type { CitationData, CitationType } from '../../src/citation';

const acc = (day: number, month: number, year: number) => ({ day, month, year });
const date = (day: number, month: number, year: number) => ({ day, month, year });

interface Case {
  name: string;
  type: CitationType;
  data: CitationData;
  entry: string;
  footnote: string;
  keyword?: string;
  pages?: string;
}

const cases: Case[] = [
  {
    name: '2.4 Hochschulschrift (Schmidt)',
    type: 'hochschulschrift',
    data: {
      authors: [{ family: 'Schmidt', given: 'Laetitia' }],
      title: 'Nähe und Distanz im professionellen Umfeld von Sozialarbeiterinnen im Bereich Asyl',
      thesisType: 'Bachelorarbeit',
      publisher: 'Hochschule für Soziale Arbeit Wallis',
      place: 'Siders',
      published: { year: 2022 },
    },
    entry:
      'Schmidt, Laetitia: Nähe und Distanz im professionellen Umfeld von Sozialarbeiterinnen im Bereich Asyl. Bachelorarbeit. Hochschule für Soziale Arbeit Wallis. Siders, 2022.',
    footnote: 'Schmidt: Sozialarbeiterinnen (2022), S. 75.',
    keyword: 'Sozialarbeiterinnen',
    pages: '75',
  },
  {
    name: '2.5 Lexikonartikel (Nipperdey/Rürup)',
    type: 'lexikonartikel',
    data: {
      authors: [
        { family: 'Nipperdey', given: 'Thomas' },
        { family: 'Rürup', given: 'Reinhard' },
      ],
      title: 'Antisemitismus',
      containerTitle: 'Geschichtliche Grundbegriffe. Historisches Lexikon zur politisch-sozialen Sprache in Deutschland',
      editors: [
        { family: 'Brunner', given: 'Otto' },
        { family: 'Conze', given: 'Werner' },
        { family: 'Koselleck', given: 'Reinhart' },
      ],
      volume: 'Bd. 1',
      place: 'Stuttgart',
      publisher: 'Klett',
      published: { year: 1972 },
      pages: '129-153',
    },
    entry:
      'Nipperdey, Thomas/Rürup, Reinhard: Antisemitismus, in: Brunner, Otto/Conze, Werner/Koselleck, Reinhart (Hg.): Geschichtliche Grundbegriffe. Historisches Lexikon zur politisch-sozialen Sprache in Deutschland, Bd. 1, Stuttgart: Klett, 1972, S. 129-153.',
    footnote: 'Nipperdey/Rürup: Antisemitismus (1972), S. 133.',
    keyword: 'Antisemitismus',
    pages: '133',
  },
  {
    name: '5.2 Musikalbum (Kiss)',
    type: 'musikalbum',
    data: {
      authors: [{ family: 'Kiss', isOrganization: true }],
      title: 'Creature of the Night',
      publisher: 'Casablanca Records',
      published: { year: 1982 },
    },
    entry: 'Kiss: Creature of the Night. Casablanca Records, 1982.',
    footnote: 'Kiss: Creature (1982).',
    keyword: 'Creature',
  },
  {
    name: '5.3 Lied (Cash)',
    type: 'lied',
    data: {
      authors: [{ family: 'Cash', given: 'Johnny' }],
      title: 'I’ve Been Everywhere',
      containerTitle: 'Unchained',
      publisher: 'Warner Bros. Records',
      published: { year: 1996 },
    },
    entry: 'Cash, Johnny: I’ve Been Everywhere. Unchained. Warner Bros. Records, 1996.',
    footnote: 'Cash: Everywhere (1996).',
    keyword: 'Everywhere',
  },
  {
    name: '5.4 Radiobeitrag (Bitter)',
    type: 'radiobeitrag',
    data: {
      authors: [{ family: 'Bitter', given: 'Sabine' }],
      title: 'Die Afrofranzosen zwischen Sarkozy und Royal',
      publisher: 'Radio DRS 2',
      containerTitle: 'Kontext',
      published: date(3, 5, 2007),
    },
    entry: 'Bitter, Sabine: Die Afrofranzosen zwischen Sarkozy und Royal. Radio DRS 2, Kontext, 03.05.2007.',
    footnote: 'Bitter: Afrofranzosen, 03.05.2007.',
    keyword: 'Afrofranzosen',
  },
  {
    name: '6.2 TV-Sendung (Ramser)',
    type: 'tv-sendung',
    data: {
      authors: [{ family: 'Ramser', given: 'Franziska' }],
      title: 'Tourismus am Limit – Wenn die Einheimischen die Nase voll haben',
      containerTitle: 'Rundschau',
      publisher: 'Schweizer Radio und Fernsehen SRF',
      published: date(21, 8, 2024),
      url: 'https://www.srf.ch/play/tv/rundschau/video/tourismus-am-limit---wenn-die-einheimischen-die-nase-voll-haben?urn=urn:srf:video:cbb8506e-7e20-4531-a0df-25ba44c4ae5c',
      accessed: acc(1, 9, 2024),
    },
    entry:
      'Ramser, Franziska: Tourismus am Limit – Wenn die Einheimischen die Nase voll haben, in: Rundschau. Schweizer Radio und Fernsehen SRF, 21.08.2024. https://www.srf.ch/play/tv/rundschau/video/tourismus-am-limit---wenn-die-einheimischen-die-nase-voll-haben?urn=urn:srf:video:cbb8506e-7e20-4531-a0df-25ba44c4ae5c, abgerufen am 01.09.2024.',
    footnote: 'Ramser: Tourismus, 21.08.2024.',
    keyword: 'Tourismus',
  },
  {
    name: '6.3 Serie auf Streamingplattform (Bridgerton)',
    type: 'serie',
    data: {
      title: 'Durch Meere getrennt',
      writers: [{ family: 'Van Dusen', given: 'Chris' }],
      producers: [{ family: 'Rimes', given: 'Shonda' }],
      producerRole: 'Produzentin',
      containerTitle: 'Bridgerton',
      season: '1',
      episode: '7',
      platform: 'Netflix',
      published: { year: 2020 },
      accessed: acc(21, 6, 2024),
    },
    entry:
      '«Durch Meere getrennt». Drehbuch: Van Dusen, Chris, Produzentin: Rimes, Shonda. Bridgerton, Staffel 1, Folge 7, Netflix 2020, abgerufen am 21.06.2024.',
    footnote: 'Meere (2020).',
    keyword: 'Meere',
  },
  {
    name: '6.5 Game (GTA IV, ohne Autor)',
    type: 'game',
    data: { title: 'Grand Theft Auto IV', publisher: 'Rockstar Games', platform: 'PC Version', published: { year: 2008 } },
    entry: 'Grand Theft Auto IV. Rockstar Games. (PC Version) 2008.',
    footnote: 'Auto IV (2008).',
    keyword: 'Auto IV',
  },
  {
    name: '6.5 Online-Game (Cave Story; Fussnote wie im Beispiel ohne Autor)',
    type: 'game',
    data: {
      authors: [{ family: 'Amaya', given: 'Daisuke' }],
      title: 'Cave Story',
      publisher: 'Nicalis',
      platform: 'Onlineversion',
      published: { year: 2004 },
      url: 'https://www.cavestory.org/download/cave-story.php',
      accessed: acc(20, 7, 2023),
    },
    entry:
      'Amaya, Daisuke: Cave Story. Nicalis. (Onlineversion) 2004. https://www.cavestory.org/download/cave-story.php, abgerufen am 20.07.2023.',
    footnote: 'Story (2004).',
    keyword: 'Story',
  },
  {
    name: '7.1 E-Mail (Hut)',
    type: 'mail',
    data: { authors: [{ family: 'Hut', given: 'Jörg' }], title: 'Schweizer Fernsehen', published: date(10, 1, 2006) },
    entry: 'Hut, Jörg: Schweizer Fernsehen, Mail vom 10.01.2006.',
    footnote: 'Hut: Fernsehen, 10.01.2006.',
    keyword: 'Fernsehen',
  },
  {
    name: '7.2 Interview (Schneider/Müller)',
    type: 'interview',
    data: {
      authors: [{ family: 'Schneider', given: 'Max' }],
      interviewee: { family: 'Müller', given: 'Markus' },
      place: 'Zürich',
      published: date(12, 1, 2009),
    },
    entry: 'Schneider, Max: Interview mit Markus Müller, Zürich, 12.01.2009.',
    footnote: 'Interview mit Markus Müller, 12.01.2009.',
  },
  {
    name: '4.1 Fotografie (Haupteingang)',
    type: 'foto',
    data: {
      authors: [{ family: 'Muster', given: 'Vera' }],
      title: 'Der Haupteingang',
      shotLocation: 'Kunsthaus Zürich',
      place: 'Zürich',
      published: date(10, 3, 2007),
    },
    entry: 'Abb. 1: Der Haupteingang. Kunsthaus Zürich. Aufnahme von Vera Muster. Zürich, 10.03.2007.',
    footnote: 'Abb. 1: Der Haupteingang. Kunsthaus Zürich, 10.03.2007.',
  },
  {
    name: '4.2 Bildagentur (Keystone)',
    type: 'foto-agentur',
    data: {
      authors: [{ family: 'della Bella', given: 'Alessandro' }],
      title: 'Porträt von Dieter Meier vor dem Schweizer Rheinfall',
      publisher: 'Keystone',
      imageId: '167707454',
      published: date(10, 8, 2012),
    },
    entry:
      'Abb. 1: della Bella, Alessandro: Porträt von Dieter Meier vor dem Schweizer Rheinfall. Keystone 167707454, 10.08.2012.',
    footnote: 'Abb. 1: Porträt von Dieter Meier vor dem Schweizer Rheinfall. della Bella, 10.08.2012.',
  },
  {
    name: '4.4 Selbsterstellte Grafik (BFS)',
    type: 'grafik',
    data: {
      title: 'Unfälle der Eisenbahnen und verunfallte Personen 1970-2023',
      dataSource: 'Bundesamt für Statistik',
      published: date(1, 7, 2024),
      url: 'https://www.bfs.admin.ch/bfs/de/home/statistiken/mobilitaet-verkehr/unfaelle-umweltauswirkungen.assetdetail.32031748.html',
      accessed: acc(10, 9, 2024),
    },
    entry:
      'Abb. 1: Unfälle der Eisenbahnen und verunfallte Personen 1970-2023. Datenquelle: Bundesamt für Statistik, 01.07.2024. https://www.bfs.admin.ch/bfs/de/home/statistiken/mobilitaet-verkehr/unfaelle-umweltauswirkungen.assetdetail.32031748.html, abgerufen am 10.09.2024.',
    footnote: 'Abb. 1: Unfälle der Eisenbahnen und verunfallte Personen 1970-2023. Datenquelle: Bundesamt für Statistik, 01.07.2024.',
  },
];

describe('Weitere Typen: Original-Beispiele', () => {
  for (const c of cases) {
    it(`${c.name}: Quellenverzeichnis`, () => {
      expect(formatEntry(c.data, c.type).text).toBe(c.entry);
    });
    it(`${c.name}: Fussnote`, () => {
      expect(formatFootnote(c.data, c.type, { keyword: c.keyword, pages: c.pages }).text).toBe(c.footnote);
    });
  }
});

describe('7.3 Gesetz (nur Fussnote)', () => {
  // KNOWN PDF QUIRK: Beispiele "Vgl. § 123 Absatz 1 StGB" ohne Schlusspunkt; Regel 1.2 verlangt Punkt.
  const g: CitationData = { lawRef: '§ 123 Absatz 1', lawAbbr: 'StGB' };
  it('Fussnote mit Vgl.', () => {
    expect(formatFootnote({ ...g, vgl: true }, 'gesetz').text).toBe('Vgl. § 123 Absatz 1 StGB.');
  });
  it('Fussnote ohne Vgl.', () => {
    expect(formatFootnote(g, 'gesetz').text).toBe('§ 123 Absatz 1 StGB.');
  });
  it('kein Eintrag im Quellenverzeichnis', () => {
    expect(ENTRY_NOT_IN_LIST.has('gesetz')).toBe(true);
    expect(ENTRY_NOT_IN_LIST.size).toBe(1);
    const r = formatEntry(g, 'gesetz');
    expect(r.text).toBe('');
    expect(r.warnings.join(' ')).toMatch(/Fussnote/);
  });
});

describe('Weitere Typen: Randfälle', () => {
  it('Brief statt Mail', () => {
    expect(formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'T', correspondence: 'Brief', published: date(1, 2, 2000) }, 'mail').text).toBe('A, B: T, Brief vom 01.02.2000.');
  });
  it('Serie ohne Rollen und ohne Staffel', () => {
    expect(formatEntry({ title: 'F', containerTitle: 'S', platform: 'Netflix', published: { year: 2020 }, accessed: acc(1, 2, 2024) }, 'serie').text).toBe('«F». S, Netflix 2020, abgerufen am 01.02.2024.');
  });
  it('Lexikonartikel ohne Band/Hg.', () => {
    expect(formatEntry({ authors: [{ family: 'A', given: 'B' }], title: 'T', containerTitle: 'Lex', place: 'P', publisher: 'V', published: { year: 2000 }, pages: 'Sp. 12' }, 'lexikonartikel').text).toBe('A, B: T, in: Lex. P: V, 2000, Sp. 12.');
  });
  it('fehlende Pflichtfelder werfen nicht und liefern Warnungen', () => {
    for (const t of ['hochschulschrift','lexikonartikel','musikalbum','lied','radiobeitrag','tv-sendung','serie','game','mail','interview','gesetz','foto','foto-agentur','grafik'] as CitationType[]) {
      const e = formatEntry({}, t);
      const f = formatFootnote({}, t);
      expect(e.warnings.length, t).toBeGreaterThan(0);
      expect(f.html).toBeDefined();
    }
  });
});

describe('Labels, Felder, Gruppen', () => {
  const all = Object.keys(FIELDS_BY_TYPE) as CitationType[];
  it('31 Typen mit Label und Feldern', () => {
    expect(all.length).toBe(31);
    for (const t of all) {
      expect(TYPE_LABELS[t], t).toBeTruthy();
      expect(FIELDS_BY_TYPE[t].length, t).toBeGreaterThan(0);
    }
  });
  it('TYPE_GROUPS enthält jeden Typ genau einmal, Link-Typen zuerst', () => {
    const flat = TYPE_GROUPS.flatMap((g) => g.types);
    expect([...flat].sort()).toEqual([...all].sort());
    expect(TYPE_GROUPS[0]!.label).toMatch(/Internet/);
    expect(TYPE_GROUPS[0]!.types).toContain('webseite');
  });
});
