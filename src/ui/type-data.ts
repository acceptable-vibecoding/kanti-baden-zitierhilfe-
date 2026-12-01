/**
 * Daten für die Quellentyp-Auswahl: Beispiele (aus den offiziellen Zitierregeln, gekürzt),
 * Suchbegriffe/Synonyme und die Reihenfolge der häufigsten Typen. Reine Daten und Suche, kein DOM.
 */
import { TYPE_GROUPS, TYPE_LABELS, type CitationType } from '../citation';

/** Häufigste Typen zuerst. */
export const COMMON_TYPES: CitationType[] = [
  'buch', 'webseite', 'online-zeitung', 'zeitungsartikel', 'zeitschriftenartikel', 'sammelband-beitrag',
  'video', 'ki', 'interview', 'film', 'podcast', 'bild',
];

/** Kurzes Beispiel des Ergebnisses (Quellenverzeichnis bzw. Fussnote bei Gesetz). */
export const TYPE_EXAMPLES: Record<CitationType, string> = {
  buch: 'Sasse, Gwendolyn: Der Krieg gegen die Ukraine, München: C.H. Beck, 2022.',
  sammelband: 'Kortüm, Hans-Henning (Hg.): Krieg im Mittelalter. Berlin: De Gruyter, 2001.',
  'sammelband-beitrag': 'Rummler, Klaus: Bildungschancen des Handys, in: Hugger, Kai-Uwe (Hg.): Digitale Jugendkulturen …',
  zeitschriftenartikel: 'Precht, Richard David: Cowboy-Kitsch, in: Der Spiegel, Nr. 25 (2021), S. 32-33.',
  zeitungsartikel: 'Zick, Tobias: Moria, die Katastrophe mit Ansage, in: Tages-Anzeiger, 10.09.2020, S. 7.',
  'online-zeitung': 'Schulz, Matthias: Die Bestie auf dem Drachenthron, in: Der Spiegel, 14.04.2002. https://…',
  webseite: 'Greenspan, Jesse: 6 Traitorous Cold War Spies, 08.03.2016. https://www.history.com/…',
  wikipedia: 'Pest, in: Wikipedia, 26.07.2024. https://de.wikipedia.org/wiki/Pest, abgerufen am …',
  'online-lexikon': 'Seiler, Roger: Pest, in: Historisches Lexikon der Schweiz, 27.09.2010. https://…',
  blog: 'Park, Sandra S.: Who Owns Your Genes? You Do, in: American Constitution Society Blog, 07.04.2010. …',
  'social-media': 'Obama, Barack [@BarackObama]: Four more years, Twitter, 06.11.2012. https://…',
  ebook: 'Taylor, Anthea: Single Women in Popular Culture (E-Book), Basingstoke: Palgrave Macmillan, 2011.',
  video: 'Thuman, Cameron: Suspended in Snow, 27.02.2024. https://vimeo.com/…, abgerufen am …',
  film: 'Adamson, Andrew/Jenson, Vicky: Shrek. Dream Works, USA, 2001.',
  podcast: 'Tschirren, Jürg: Der hungrigen KI gehen die Daten aus, in: Digital Podcast. 24.05.2024. https://…',
  bild: 'Abb. 1: Cohen, Lester: Johnny Depp an der Public Enemies Premiere. WireImage.com, 23.06.2009. …',
  ki: 'ChatGPT (Version 3.5): «Erstelle eine Liste mit 10 möglichen Forschungsfragen …», 14.05.2024. …',
  hochschulschrift: 'Schmidt, Laetitia: Nähe und Distanz … Bachelorarbeit. Hochschule für Soziale Arbeit Wallis. Siders, 2022.',
  lexikonartikel: 'Nipperdey, Thomas/Rürup, Reinhard: Antisemitismus, in: Brunner, Otto (Hg.): Geschichtliche Grundbegriffe …',
  musikalbum: 'Kiss: Creature of the Night. Casablanca Records, 1982.',
  lied: 'Cash, Johnny: I’ve Been Everywhere. Unchained. Warner Bros. Records, 1996.',
  radiobeitrag: 'Bitter, Sabine: Die Afrofranzosen zwischen Sarkozy und Royal. Radio DRS 2, Kontext, 03.05.2007.',
  'tv-sendung': 'Ramser, Franziska: Tourismus am Limit, in: Rundschau. Schweizer Radio und Fernsehen SRF, 21.08.2024. …',
  serie: '«Durch Meere getrennt». Drehbuch: Van Dusen, Chris … Bridgerton, Staffel 1, Folge 7, Netflix 2020, …',
  game: 'Grand Theft Auto IV. Rockstar Games. (PC Version) 2008.',
  mail: 'Hut, Jörg: Schweizer Fernsehen, Mail vom 10.01.2006.',
  interview: 'Schneider, Max: Interview mit Markus Müller, Zürich, 12.01.2009.',
  gesetz: 'Fussnote: Vgl. § 123 Absatz 1 StGB',
  foto: 'Abb. 1: Der Haupteingang. Kunsthaus Zürich. Aufnahme von Vera Muster. Zürich, 10.03.2007.',
  'foto-agentur': 'Abb. 1: della Bella, Alessandro: Porträt von Dieter Meier vor dem Schweizer Rheinfall. Keystone 167707454, 10.08.2012.',
  grafik: 'Abb. 1: Unfälle der Eisenbahnen 1970-2023. Datenquelle: Bundesamt für Statistik, 01.07.2024. …',
};

/** Alltagsbegriffe, nach denen Schüler:innen suchen. Der Typname selbst wird immer mitgesucht. */
export const TYPE_KEYWORDS: Record<CitationType, string[]> = {
  buch: ['Roman', 'Sachbuch', 'Lektüre', 'Schulbuch', 'Lehrbuch', 'ISBN', 'Buchtitel', 'Biografie'],
  sammelband: ['Herausgeber', 'Hg', 'Sammelwerk', 'Anthologie', 'Buch mit mehreren Autoren'],
  'sammelband-beitrag': ['Kapitel', 'Buchkapitel', 'Aufsatz', 'Beitrag', 'Sammelband', 'Herausgeber', 'Kapitel in Buch'],
  zeitschriftenartikel: ['Zeitschrift', 'Magazin', 'Journal', 'Fachartikel', 'Studie', 'Paper', 'Aufsatz', 'Artikel', 'Heft', 'Beobachter', 'Spiegel', 'DOI'],
  zeitungsartikel: ['Zeitung', 'Zeitungsartikel', 'Print', 'gedruckt', 'Artikel', 'Tages-Anzeiger', 'NZZ', 'Aargauer Zeitung'],
  'online-zeitung': ['Zeitung', 'Zeitungsartikel', 'Artikel', 'News', 'Nachrichten', 'NZZ', 'SRF', '20 Minuten', 'Tages-Anzeiger', 'Blick', 'online', 'Medienartikel'],
  webseite: ['Website', 'Homepage', 'Internet', 'Link', 'Seite', 'Webseite', 'Online', 'Artikel', 'URL'],
  wikipedia: ['Wiki', 'Enzyklopädie', 'Lexikon online'],
  'online-lexikon': ['Lexikon', 'HLS', 'Historisches Lexikon', 'Online-Lexikon', 'Enzyklopädie', 'Brockhaus online'],
  blog: ['Blogbeitrag', 'Weblog', 'Blogartikel'],
  'social-media': ['Instagram', 'TikTok', 'Twitter', 'X', 'Facebook', 'Post', 'Tweet', 'Social Media', 'Snapchat', 'LinkedIn', 'Reddit'],
  ebook: ['E-Book', 'Kindle', 'EPUB', 'digitales Buch', 'Onleihe'],
  video: ['YouTube', 'Vimeo', 'Clip', 'Tutorial', 'Erklärvideo', 'Dokumentation', 'Reel'],
  film: ['Kino', 'Spielfilm', 'Dokumentarfilm', 'DVD', 'Movie', 'Regie'],
  podcast: ['Audio', 'Spotify', 'Folge', 'Podcastfolge', 'hören'],
  bild: ['Foto', 'Bild', 'Abbildung', 'Grafik', 'Illustration', 'Screenshot', 'Google Bilder', 'Internetbild'],
  ki: ['ChatGPT', 'KI', 'AI', 'Gemini', 'Claude', 'Copilot', 'Perplexity', 'Prompt', 'Chatbot', 'künstliche Intelligenz', 'Caktus', 'GPT'],
  hochschulschrift: ['Bachelorarbeit', 'Masterarbeit', 'Dissertation', 'Diplomarbeit', 'Maturaarbeit', 'Abschlussarbeit', 'Uni', 'unveröffentlicht'],
  lexikonartikel: ['Lexikon', 'Brockhaus', 'Enzyklopädie', 'Nachschlagewerk', 'Print'],
  musikalbum: ['Album', 'CD', 'Musik', 'Platte', 'LP'],
  lied: ['Song', 'Musik', 'Titel', 'Track', 'Stück'],
  radiobeitrag: ['Radio', 'SRF', 'DRS', 'Sendung hören', 'Radiosendung'],
  'tv-sendung': ['Fernsehen', 'TV', 'Sendung', 'Rundschau', 'Tagesschau', 'Doku', 'Fernsehsendung', 'SRF'],
  serie: ['Netflix', 'Disney', 'Streaming', 'Folge', 'Staffel', 'Amazon Prime', 'Serie'],
  game: ['Videospiel', 'Spiel', 'Gaming', 'Computerspiel', 'Konsole'],
  mail: ['E-Mail', 'Email', 'Brief', 'Nachricht', 'Korrespondenz', 'Schreiben'],
  interview: ['Gespräch', 'Befragung', 'mündlich', 'Auskunft', 'Experteninterview', 'Interviewpartner', 'Telefonat'],
  gesetz: ['Recht', 'Rechtsnorm', 'Verordnung', 'StGB', 'ZGB', 'OR', 'Bundesverfassung', 'Paragraph', 'Artikel', 'Gesetzesartikel'],
  foto: ['Foto', 'Fotografie', 'Bild', 'selbst fotografiert', 'eigenes Foto', 'eigene Aufnahme', 'Abbildung'],
  'foto-agentur': ['Keystone', 'Getty', 'Bildagentur', 'Foto', 'Pressefoto', 'Agenturbild', 'Abbildung'],
  grafik: ['Diagramm', 'Statistik', 'Tabelle', 'selbst erstellt', 'Chart', 'eigene Grafik', 'Schaubild', 'Abbildung'],
};

export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9+ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface TypeMatch {
  type: CitationType;
  score: number;
}

/** Sucht Quellentypen nach Name und Synonymen. Beste Treffer zuerst; leere Suche -> []. */
export function searchTypes(query: string): TypeMatch[] {
  const q = norm(query);
  if (!q) return [];
  const tokens = q.split(' ');
  const out: TypeMatch[] = [];
  for (const group of TYPE_GROUPS) {
    for (const type of group.types) {
      const label = norm(TYPE_LABELS[type]);
      const words = [label, ...TYPE_KEYWORDS[type].map(norm)];
      let total = 0;
      let ok = true;
      for (const tok of tokens) {
        let best = 0;
        for (const [i, w] of words.entries()) {
          const wordList = w.split(' ');
          let s = 0;
          if (w === tok) s = i === 0 ? 100 : 80;
          else if (w.startsWith(tok)) s = i === 0 ? 70 : 60;
          else if (wordList.some((x) => x === tok)) s = 55;
          else if (wordList.some((x) => x.startsWith(tok))) s = 45;
          else if (tok.length >= 3 && w.includes(tok)) s = 20;
          if (s > best) best = s;
        }
        if (!best) {
          ok = false;
          break;
        }
        total += best;
      }
      if (ok) {
        const common = COMMON_TYPES.indexOf(type);
        out.push({ type, score: total + (common >= 0 ? 5 - common * 0.1 : 0) });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score);
}
