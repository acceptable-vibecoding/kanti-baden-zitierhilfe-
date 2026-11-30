import { describe, expect, it } from 'vitest';
import { formatEntry, formatFootnote } from '../../src/citation';
import type { CitationData, CitationType } from '../../src/citation';

/** Verbatim-Beispiele aus zitierregeln.md (5. Auflage 2025), gegengeprüft mit raw_2025.txt. */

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
  figureNumber?: number;
}

const FULL_PROMPT =
  'Du bist einer der besten Berater für Maturitätsarbeiten, die im Abschlussjahr am Gymnasium erstellt werden und berätst mich. In meiner Maturitätsarbeit beschäftige ich mich mit dem Thema [...]. Erstelle eine Liste mit 10 möglichen Forschungsfragen zum Thema [...], die auf der Grundlage der neuesten Erkenntnisse zum Thema basieren.';

const cases: Case[] = [
  {
    name: '2.1 Buch (Kulke/Rothermund, 2. Auflage)',
    type: 'buch',
    data: {
      authors: [
        { family: 'Kulke', given: 'Hermann' },
        { family: 'Rothermund', given: 'Dietmar' },
      ],
      title: 'Geschichte Indiens',
      subtitle: 'Von der Induskultur bis heute',
      place: 'München',
      publisher: 'C.H. Beck',
      published: { year: 1998 },
      edition: '2. Auflage',
    },
    entry:
      'Kulke, Hermann/Rothermund, Dietmar: Geschichte Indiens. Von der Induskultur bis heute, München: C.H. Beck, 1998 (2. Auflage).',
    footnote: 'Kulke/Rothermund: Indien (1998), S. 24.',
    keyword: 'Indien',
    pages: '24',
  },
  {
    name: 'S.5 Buch (Sasse)',
    type: 'buch',
    data: {
      authors: [{ family: 'Sasse', given: 'Gwendolyn' }],
      title: 'Der Krieg gegen die Ukraine',
      subtitle: 'Hintergründe, Ereignisse, Folgen',
      place: 'München',
      publisher: 'C.H. Beck',
      published: { year: 2022 },
      edition: '1',
    },
    entry:
      'Sasse, Gwendolyn: Der Krieg gegen die Ukraine. Hintergründe, Ereignisse, Folgen, München: C.H. Beck, 2022.',
    footnote: 'Sasse: Ukraine (2022), S. 24.',
    keyword: 'Ukraine',
    pages: '24',
  },
  {
    name: '2.2 Sammelband (Kortüm; Punkt vor Ort wie im Beispiel)',
    type: 'sammelband',
    data: {
      editors: [{ family: 'Kortüm', given: 'Hans-Henning' }],
      authors: [],
      title: 'Krieg im Mittelalter',
      place: 'Berlin',
      publisher: 'De Gruyter',
      published: { year: 2001 },
    },
    entry: 'Kortüm, Hans-Henning (Hg.): Krieg im Mittelalter. Berlin: De Gruyter, 2001.',
    footnote: 'Kortüm (Hg.): Krieg (2001), S. 280-281.',
    keyword: 'Krieg',
    pages: '280-281',
  },
  {
    name: '2.3 Beitrag in einem Sammelband (Rummler)',
    type: 'sammelband-beitrag',
    data: {
      authors: [{ family: 'Rummler', given: 'Klaus' }],
      title: 'Bildungschancen des Handys in alltagsästhetisch geprägten Jugendkulturen',
      containerTitle: 'Digitale Jugendkulturen',
      editors: [{ family: 'Hugger', given: 'Kai-Uwe' }],
      place: 'Wiesbaden',
      publisher: 'Springer',
      published: { year: 2013 },
      edition: '2',
      pages: '301-316',
    },
    entry:
      'Rummler, Klaus: Bildungschancen des Handys in alltagsästhetisch geprägten Jugendkulturen, in: Hugger, Kai-Uwe (Hg.): Digitale Jugendkulturen. Wiesbaden: Springer, 2013 (2. Auflage), S. 301-316.',
    footnote: 'Rummler: Bildungschancen (2013), S. 312.',
    keyword: 'Bildungschancen',
    pages: '312',
  },
  {
    name: '2.6 Zeitungsartikel Print (Zick)',
    type: 'zeitungsartikel',
    data: {
      authors: [{ family: 'Zick', given: 'Tobias' }],
      title: 'Moria, die Katastrophe mit Ansage',
      containerTitle: 'Tages-Anzeiger',
      published: date(10, 9, 2020),
      pages: '7',
    },
    entry: 'Zick, Tobias: Moria, die Katastrophe mit Ansage, in: Tages-Anzeiger, 10.09.2020, S. 7.',
    footnote: 'Zick: Moria, 10.09.2020, S. 7.',
    keyword: 'Moria',
    pages: '7',
  },
  {
    name: '2.7 Zeitschriftenartikel mit Band (Berni)',
    type: 'zeitschriftenartikel',
    data: {
      authors: [{ family: 'Berni', given: 'Marcel' }],
      title: 'The Forever War',
      subtitle: 'New Perspectives on the Vietnam War',
      containerTitle: 'Journal of Contemporary History',
      volume: '56',
      issue: '1',
      published: { year: 2020 },
      pages: '216-226',
    },
    entry:
      'Berni, Marcel: The Forever War. New Perspectives on the Vietnam War, in: Journal of Contemporary History 56, Nr. 1 (2020), S. 216-226.',
    footnote: 'Berni: War (2020), S. 220.',
    keyword: 'War',
    pages: '220',
  },
  {
    name: '2.7 Zeitschriftenartikel ohne Band (Precht)',
    type: 'zeitschriftenartikel',
    data: {
      authors: [{ family: 'Precht', given: 'Richard David' }],
      title: 'Cowboy-Kitsch',
      containerTitle: 'Der Spiegel',
      issue: '25',
      published: { year: 2021 },
      pages: '32-33',
    },
    entry: 'Precht, Richard David: Cowboy-Kitsch, in: Der Spiegel, Nr. 25 (2021), S. 32-33.',
    footnote: 'Precht: Cowboy-Kitsch (2021), S. 33.',
    keyword: 'Cowboy-Kitsch',
    pages: '33',
  },
  {
    name: 'S.5 Zeitschriftenartikel (Ott, Jg./Nr.)',
    type: 'zeitschriftenartikel',
    data: {
      authors: [{ family: 'Ott', given: 'Anne' }],
      title: 'Meine perfekt versteckte Depression',
      containerTitle: 'Psychologie heute',
      volume: 'Jg. 51',
      issue: 'Nr. 4',
      published: { year: 2024 },
      pages: '12-23',
    },
    entry:
      'Ott, Anne: Meine perfekt versteckte Depression, in: Psychologie heute, Jg. 51, Nr. 4 (2024), S. 12-23.',
    footnote: 'Ott: Depression (2024), S. 12.',
    keyword: 'Depression',
    pages: '12',
  },
  {
    name: '3.1 Webquelle mit Autor (Greenspan)',
    type: 'webseite',
    data: {
      authors: [{ family: 'Greenspan', given: 'Jesse' }],
      title: '6 Traitorous Cold War Spies',
      published: date(8, 3, 2016),
      url: 'https://www.history.com/news/6-traitorous-cold-war-spies',
      accessed: acc(10, 8, 2024),
    },
    entry:
      'Greenspan, Jesse: 6 Traitorous Cold War Spies, 08.03.2016. https://www.history.com/news/6-traitorous-cold-war-spies, abgerufen am 10.08.2024.',
    footnote: 'Greenspan: Spies, 08.03.2016.',
    keyword: 'Spies',
  },
  {
    name: 'S.5 Webquelle mit Organisation nach Titel (Slat)',
    type: 'webseite',
    data: {
      authors: [{ family: 'Slat', given: 'Boyan' }],
      title: 'Whales likely impacted by the Great Pacific garbage patch',
      siteName: 'The Ocean Cleanup',
      published: date(10, 4, 2019),
      url: 'https://www.theoceancleanup.com/updates/whales-likely-impacted-by-great-pacific-garbage-patch',
      accessed: acc(20, 8, 2024),
    },
    entry:
      'Slat, Boyan: Whales likely impacted by the Great Pacific garbage patch. The Ocean Cleanup, 10.04.2019. https://www.theoceancleanup.com/updates/whales-likely-impacted-by-great-pacific-garbage-patch, abgerufen am 20.08.2024.',
    footnote: 'Slat: Garbage, 10.04.2019.',
    keyword: 'Garbage',
  },
  {
    name: '3.2 Wikipedia (Pest)',
    type: 'wikipedia',
    data: {
      authors: [],
      title: 'Pest',
      containerTitle: 'Wikipedia',
      published: date(26, 7, 2024),
      url: 'https://de.wikipedia.org/wiki/Pest',
      accessed: acc(10, 8, 2024),
    },
    entry: 'Pest, in: Wikipedia, 26.07.2024. https://de.wikipedia.org/wiki/Pest, abgerufen am 10.08.2024.',
    footnote: 'Pest, in: Wikipedia, 26.07.2024.',
  },
  {
    name: '3.2 Webseite ohne Autor (gleiches Muster wie Wikipedia)',
    type: 'webseite',
    data: {
      authors: [],
      title: 'Pest',
      siteName: 'Wikipedia',
      published: date(26, 7, 2024),
      url: 'https://de.wikipedia.org/wiki/Pest',
      accessed: acc(10, 8, 2024),
    },
    entry: 'Pest, in: Wikipedia, 26.07.2024. https://de.wikipedia.org/wiki/Pest, abgerufen am 10.08.2024.',
    footnote: 'Pest, in: Wikipedia, 26.07.2024.',
  },
  {
    name: '3.3 Medienartikel online (Schulz)',
    type: 'online-zeitung',
    data: {
      authors: [{ family: 'Schulz', given: 'Matthias' }],
      title: 'Die Bestie auf dem Drachenthron',
      containerTitle: 'Der Spiegel',
      published: date(14, 4, 2002),
      url: 'http://www.spiegel.de/spiegel/print/d-22078620.html',
      accessed: acc(10, 8, 2024),
    },
    entry:
      'Schulz, Matthias: Die Bestie auf dem Drachenthron, in: Der Spiegel, 14.04.2002. http://www.spiegel.de/spiegel/print/d-22078620.html, abgerufen am 10.08.2024.',
    footnote: 'Schulz: Bestie, 14.04.2002.',
    keyword: 'Bestie',
  },
  {
    name: '3.4 E-Book mit DOI (Taylor)',
    type: 'ebook',
    data: {
      authors: [{ family: 'Taylor', given: 'Anthea' }],
      title: 'Single Women in Popular Culture',
      subtitle: 'The Limits of Postfeminism',
      place: 'Basingstoke',
      publisher: 'Palgrave Macmillan',
      published: { year: 2011 },
      doi: '10.1057/9780230358607',
    },
    entry:
      'Taylor, Anthea: Single Women in Popular Culture. The Limits of Postfeminism (E-Book), Basingstoke: Palgrave Macmillan, 2011. DOI: 10.1057/9780230358607.',
    footnote: 'Taylor: Women (2011), Abs. 2.',
    keyword: 'Women',
    pages: 'Abs. 2',
  },
  {
    name: '3.4 Buch im Web (Benedictow)',
    type: 'ebook',
    data: {
      authors: [{ family: 'Benedictow', given: 'Ole Jørgen' }],
      title: 'The Black Death 1346-1353',
      subtitle: 'The Complete History',
      place: 'Woodbridge',
      publisher: 'Boydell Press',
      published: { year: 2004 },
      url: 'https://books.google.ch/books/about/The_Black_Death_1346_1353.html?id=KjLHAOE7irsC&redir_esc=y',
      accessed: acc(10, 8, 2024),
    },
    entry:
      'Benedictow, Ole Jørgen: The Black Death 1346-1353. The Complete History (E-Book), Woodbridge: Boydell Press, 2004. https://books.google.ch/books/about/The_Black_Death_1346_1353.html?id=KjLHAOE7irsC&redir_esc=y, abgerufen am 10.08.2024.',
    footnote: 'Benedictow: Death (2004), S. 41.',
    keyword: 'Death',
    pages: '41',
  },
  {
    name: '3.5 Blog (Park)',
    type: 'blog',
    data: {
      authors: [{ family: 'Park', given: 'Sandra S.' }],
      title: 'Who Owns Your Genes? You Do',
      containerTitle: 'American Constitution Society Blog',
      published: date(7, 4, 2010),
      url: 'http://www.acslaw.org/node/15777',
      accessed: acc(16, 8, 2012),
    },
    entry:
      'Park, Sandra S.: Who Owns Your Genes? You Do, in: American Constitution Society Blog, 07.04.2010. http://www.acslaw.org/node/15777, abgerufen am 16.08.2012.',
    footnote: 'Park: Genes, 07.04.2010.',
    keyword: 'Genes',
  },
  {
    name: '3.6 Social Media (Obama)',
    type: 'social-media',
    data: {
      authors: [{ family: 'Obama', given: 'Barack' }],
      account: '@BarackObama',
      title: 'Four more years',
      platform: 'Twitter',
      published: date(6, 11, 2012),
      url: 'https://twitter.com/BarackObama/status/266031293945503744',
      accessed: acc(5, 6, 2015),
    },
    entry:
      'Obama, Barack [@BarackObama]: Four more years, Twitter, 06.11.2012. https://twitter.com/BarackObama/status/266031293945503744, abgerufen am 05.06.2015.',
    footnote: 'Obama: Years, 06.11.2012.',
    keyword: 'Years',
  },
  {
    name: '3.6 Social Media (SRG, Organisation, Titel mit «…»)',
    type: 'social-media',
    data: {
      authors: [{ family: 'SRG Deutschschweiz', isOrganization: true }],
      account: '@srgdeutschschweiz',
      title: 'In einer digitalisierten Welt wird Medienkompetenz immer wichtiger «…»',
      platform: 'Instagram',
      published: date(23, 9, 2024),
      url: 'https://www.instagram.com/p/DAQW8B1uuv_/',
      accessed: acc(30, 10, 2024),
    },
    entry:
      'SRG Deutschschweiz [@srgdeutschschweiz]: In einer digitalisierten Welt wird Medienkompetenz immer wichtiger «…», Instagram, 23.09.2024. https://www.instagram.com/p/DAQW8B1uuv_/, abgerufen am 30.10.2024.',
    footnote: 'SRG Deutschschweiz: Medienkompetenz, 23.09.2024.',
    keyword: 'Medienkompetenz',
  },
  {
    name: '3.7 Online-Lexikon (Seiler)',
    type: 'online-lexikon',
    data: {
      authors: [{ family: 'Seiler', given: 'Roger' }],
      title: 'Pest',
      containerTitle: 'Historisches Lexikon der Schweiz',
      published: date(27, 9, 2010),
      url: 'https://hls-dhs-dss.ch/de/articles/007980/2010-09-27/',
      accessed: acc(24, 3, 2024),
    },
    entry:
      'Seiler, Roger: Pest, in: Historisches Lexikon der Schweiz, 27.09.2010. https://hls-dhs-dss.ch/de/articles/007980/2010-09-27/, abgerufen am 24.03.2024.',
    footnote: 'Seiler: Pest, 27.09.2010.',
    keyword: 'Pest',
  },
  {
    name: '3.8 KI ChatGPT (Version 3.5)',
    type: 'ki',
    data: {
      aiName: 'ChatGPT',
      aiVersion: 'Version 3.5',
      prompt: FULL_PROMPT,
      communicationDate: date(14, 5, 2024),
      usage: 'Zweite Antwort weiterentwickelt und als Basis übernommen.',
    },
    entry: `ChatGPT (Version 3.5): «${FULL_PROMPT}», 14.05.2024. Zweite Antwort weiterentwickelt und als Basis übernommen.`,
    footnote:
      'ChatGPT: «Du bist einer der besten Berater für Maturitätsarbeiten [...]», 14.05.2024.',
  },
  {
    name: '3.8 KI Caktus (Version 1; FN analog zu ChatGPT, im PDF nicht ausgeschrieben)',
    type: 'ki',
    data: {
      aiName: 'Caktus',
      aiVersion: 'Version 1',
      prompt:
        'Du bist einer der besten Berater für Maturitätsarbeiten, die im Abschlussjahr am Gymnasium erstellt werden und berätst mich. In meiner Maturitätsarbeit beschäftige ich mich mit dem Thema [...]. Konkret geht es darum, dass [...]. Erstelle eine Liste mit 7 möglichen [...].',
      communicationDate: date(14, 5, 2024),
      usage: 'Antwort als Inspiration verwendet.',
    },
    entry:
      'Caktus (Version 1): «Du bist einer der besten Berater für Maturitätsarbeiten, die im Abschlussjahr am Gymnasium erstellt werden und berätst mich. In meiner Maturitätsarbeit beschäftige ich mich mit dem Thema [...]. Konkret geht es darum, dass [...]. Erstelle eine Liste mit 7 möglichen [...].», 14.05.2024. Antwort als Inspiration verwendet.',
    footnote:
      'Caktus: «Du bist einer der besten Berater für Maturitätsarbeiten [...]», 14.05.2024.',
  },
  {
    name: '3.8 KI Perplexity (Pro Version; FN analog zu ChatGPT, im PDF nicht ausgeschrieben)',
    type: 'ki',
    data: {
      aiName: 'Perplexity',
      aiVersion: 'Pro Version',
      prompt:
        'Du bist einer der besten Berater für Maturitätsarbeiten, die im Abschlussjahr am Gymnasium erstellt werden und berätst mich. In meiner Maturitätsarbeit beschäftige ich mich mit dem Thema [...]. Konkret geht es darum herauszufinden, [...]. Mache mir einen Vorschlag für den Aufbau meiner wissenschaftlichen Arbeit und erstelle Fragen, die in den jeweiligen Kapiteln beantwortet werden sollten.',
      communicationDate: date(14, 5, 2024),
      usage: 'Aufbau zum Teil übernommen, Fragen als Inspiration verwendet.',
    },
    entry:
      'Perplexity (Pro Version): «Du bist einer der besten Berater für Maturitätsarbeiten, die im Abschlussjahr am Gymnasium erstellt werden und berätst mich. In meiner Maturitätsarbeit beschäftige ich mich mit dem Thema [...]. Konkret geht es darum herauszufinden, [...]. Mache mir einen Vorschlag für den Aufbau meiner wissenschaftlichen Arbeit und erstelle Fragen, die in den jeweiligen Kapiteln beantwortet werden sollten.», 14.05.2024. Aufbau zum Teil übernommen, Fragen als Inspiration verwendet.',
    footnote:
      'Perplexity: «Du bist einer der besten Berater für Maturitätsarbeiten [...]», 14.05.2024.',
  },
  {
    name: '4.3 Bild aus dem Web (Cohen)',
    type: 'bild',
    data: {
      authors: [{ family: 'Cohen', given: 'Lester' }],
      title: 'Johnny Depp an der Public Enemies Premiere',
      siteName: 'WireImage.com',
      published: date(23, 6, 2009),
      url: 'http://www.imdb.com/media/rm994805760/nm0000136',
      accessed: acc(31, 7, 2009),
    },
    entry:
      'Abb. 1: Cohen, Lester: Johnny Depp an der Public Enemies Premiere. WireImage.com, 23.06.2009. http://www.imdb.com/media/rm994805760/nm0000136, abgerufen am 31.07.2009.',
    footnote: 'Abb. 1: Johnny Depp an der Public Enemies Premiere. Cohen, 23.06.2009.',
  },
  {
    name: '5.1 Podcast (Tschirren)',
    type: 'podcast',
    data: {
      authors: [{ family: 'Tschirren', given: 'Jürg' }],
      title: 'Der hungrigen KI gehen die Daten aus',
      containerTitle: 'Digital Podcast',
      published: date(24, 5, 2024),
      url: 'https://www.srf.ch/audio/digital-podcast/der-hungrigen-ki-gehen-die-daten-aus?id=12595967',
      accessed: acc(15, 8, 2024),
    },
    entry:
      'Tschirren, Jürg: Der hungrigen KI gehen die Daten aus, in: Digital Podcast. 24.05.2024. https://www.srf.ch/audio/digital-podcast/der-hungrigen-ki-gehen-die-daten-aus?id=12595967, abgerufen am 15.08.2024.',
    footnote: 'Tschirren: KI, 24.05.2024.',
    keyword: 'KI',
  },
  {
    name: '6.1 Film (Shrek)',
    type: 'film',
    data: {
      authors: [
        { family: 'Adamson', given: 'Andrew' },
        { family: 'Jenson', given: 'Vicky' },
      ],
      title: 'Shrek',
      publisher: 'Dream Works',
      country: 'USA',
      published: { year: 2001 },
    },
    entry: 'Adamson, Andrew/Jenson, Vicky: Shrek. Dream Works, USA, 2001.',
    footnote: 'Adamson/Jenson: Shrek (2001).',
    keyword: 'Shrek',
  },
  {
    name: '6.4 Video Vimeo (Thuman)',
    type: 'video',
    data: {
      authors: [{ family: 'Thuman', given: 'Cameron' }],
      title: 'Suspended in Snow',
      published: date(27, 2, 2024),
      url: 'https://vimeo.com/channels/staffpicks/917286232',
      accessed: acc(24, 8, 2024),
    },
    entry:
      'Thuman, Cameron: Suspended in Snow, 27.02.2024. https://vimeo.com/channels/staffpicks/917286232, abgerufen am 24.08.2024.',
    footnote: 'Thuman: Snow, 27.02.2024.',
    keyword: 'Snow',
  },
  {
    name: '6.4 Video YouTube (Username)',
    type: 'video',
    data: {
      authors: [{ family: 'ItsJustSomeRandomGuy', isOrganization: true }],
      title: 'Hi, I’m a Marvel…and I’m a DC: Wolverine (Deadpool) and Watchmen',
      published: date(1, 5, 2009),
      url: 'http://www.youtube.com/watch?v=G1R5PhReY5k',
      accessed: acc(31, 7, 2009),
    },
    entry:
      'ItsJustSomeRandomGuy: Hi, I’m a Marvel…and I’m a DC: Wolverine (Deadpool) and Watchmen, 01.05.2009. http://www.youtube.com/watch?v=G1R5PhReY5k, abgerufen am 31.07.2009.',
    footnote: 'ItsJustSomeRandomGuy: Marvel, 01.05.2009.',
    keyword: 'Marvel',
  },
];

describe('Original-Beispiele (zitierregeln.md / raw_2025.txt)', () => {
  for (const c of cases) {
    it(`${c.name}: Quellenverzeichnis`, () => {
      const r = formatEntry(c.data, c.type, { figureNumber: c.figureNumber });
      expect(r.text).toBe(c.entry);
    });
    it(`${c.name}: Fussnote`, () => {
      const r = formatFootnote(c.data, c.type, { keyword: c.keyword, pages: c.pages });
      expect(r.text).toBe(c.footnote);
    });
  }

  it('hat mindestens 25 Beispielfaelle', () => {
    expect(cases.length).toBeGreaterThanOrEqual(25);
  });
});
