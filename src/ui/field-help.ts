/**
 * Platzhalter (realistische Beispiele aus den offiziellen Zitierregeln) und kurze Hinweise pro Feld.
 * `overrides` gelten für einen bestimmten Quellentyp, `base` für alle.
 */
import type { CitationType, FieldSpec } from '../citation';

export interface FieldHelp {
  placeholder?: string;
  hint?: string;
}

const base: Record<string, FieldHelp> = {
  authors: { placeholder: 'z. B. Muster, Max', hint: 'Nachname, Vorname oder Vorname Nachname. Mehrere Personen: eine Zeile pro Person.' },
  editors: { placeholder: 'z. B. Hugger, Kai-Uwe' },
  title: { placeholder: 'z. B. Geschichte Indiens' },
  subtitle: { placeholder: 'z. B. Von der Induskultur bis heute', hint: 'Steht auf dem Buchtitel unter oder nach dem Haupttitel.' },
  place: { placeholder: 'z. B. München', hint: 'Fehlt der Ort, steht automatisch «o.O.».' },
  publisher: { placeholder: 'z. B. C.H. Beck' },
  edition: { placeholder: 'z. B. 2', hint: 'Nur ab der 2. Auflage angeben.' },
  published: { placeholder: 'z. B. 12.03.2024' },
  updated: { placeholder: 'z. B. 12.03.2024' },
  volume: { placeholder: 'z. B. 56', hint: 'Bandnummer oder Jahrgang, z. B. 56 oder «Jg. 51».' },
  issue: { placeholder: 'z. B. 4', hint: 'Heftnummer.' },
  pages: { placeholder: 'z. B. 216-226' },
  doi: { placeholder: 'z. B. 10.1057/9780230358607' },
  isbn: { placeholder: 'z. B. 978-3-406-78048-9' },
  url: { placeholder: 'z. B. https://www.history.com/news/…', hint: 'Adresse aus der Browser-Leiste kopieren.' },
  accessed: { placeholder: 'z. B. 10.08.2024', hint: 'Der Tag, an dem du die Seite angeschaut hast.' },
  siteName: { placeholder: 'z. B. The Ocean Cleanup' },
  containerTitle: { placeholder: 'z. B. Der Spiegel' },
  account: { placeholder: 'z. B. @BarackObama' },
  platform: { placeholder: 'z. B. Instagram' },
  postText: { placeholder: 'z. B. Four more years' },
  country: { placeholder: 'z. B. USA' },
  aiName: { placeholder: 'z. B. ChatGPT' },
  aiVersion: { placeholder: 'z. B. Version 3.5' },
  prompt: { placeholder: 'z. B. Erstelle eine Liste mit 10 möglichen Forschungsfragen zum Thema …', hint: 'Genau so, wie du es eingegeben hast (copy-paste).' },
  usage: { placeholder: 'z. B. Antwort als Inspiration verwendet.', hint: 'Wie hast du die Antwort verwendet?' },
  communicationDate: { placeholder: 'z. B. 14.05.2024', hint: 'Datum deines Chats mit der KI.' },
  thesisType: { placeholder: 'z. B. Bachelorarbeit' },
  season: { placeholder: 'z. B. 1' },
  episode: { placeholder: 'z. B. 7' },
  producerRole: { placeholder: 'z. B. Produzentin' },
  correspondence: { placeholder: 'Mail oder Brief' },
  interviewee: { placeholder: 'z. B. Markus Müller', hint: 'Vorname Nachname der befragten Person.' },
  shotLocation: { placeholder: 'z. B. Kunsthaus Zürich' },
  imageId: { placeholder: 'z. B. 167707454' },
  dataSource: { placeholder: 'z. B. Bundesamt für Statistik' },
  lawAbbr: { placeholder: 'z. B. StGB' },
  lawRef: { placeholder: 'z. B. § 123 Absatz 1' },
  writers: { placeholder: 'z. B. Van Dusen, Chris' },
  producers: { placeholder: 'z. B. Rimes, Shonda' },
};

const overrides: Partial<Record<CitationType, Record<string, FieldHelp>>> = {
  buch: { authors: { placeholder: 'z. B. Sasse, Gwendolyn' }, title: { placeholder: 'z. B. Der Krieg gegen die Ukraine' }, subtitle: { placeholder: 'z. B. Hintergründe, Ereignisse, Folgen' }, published: { placeholder: 'z. B. 2022', hint: 'Erscheinungsjahr, steht im Impressum. Fehlt es, steht «o.J.».' } },
  sammelband: { editors: { placeholder: 'z. B. Kortüm, Hans-Henning' }, title: { placeholder: 'z. B. Krieg im Mittelalter' }, published: { placeholder: 'z. B. 2001', hint: 'Erscheinungsjahr, steht im Impressum.' } },
  'sammelband-beitrag': {
    authors: { placeholder: 'z. B. Rummler, Klaus', hint: 'Wer hat den Beitrag geschrieben (nicht der Herausgeber)?' },
    title: { placeholder: 'z. B. Bildungschancen des Handys in alltagsästhetisch geprägten Jugendkulturen' },
    containerTitle: { placeholder: 'z. B. Digitale Jugendkulturen' },
    editors: { placeholder: 'z. B. Hugger, Kai-Uwe' },
    pages: { placeholder: 'z. B. 301-316', hint: 'Seiten des ganzen Beitrags im Sammelband.' },
    published: { placeholder: 'z. B. 2013' },
  },
  zeitschriftenartikel: {
    authors: { placeholder: 'z. B. Berni, Marcel' },
    title: { placeholder: 'z. B. The Forever War' },
    subtitle: { placeholder: 'z. B. New Perspectives on the Vietnam War' },
    containerTitle: { placeholder: 'z. B. Journal of Contemporary History' },
    published: { placeholder: 'z. B. 2020', hint: 'Erscheinungsjahr.' },
    pages: { placeholder: 'z. B. 216-226', hint: 'Seiten des ganzen Artikels.' },
    doi: { hint: 'Nur bei Online-Artikeln.' },
    url: { hint: 'Nur bei Online-Artikeln.' },
  },
  zeitungsartikel: {
    authors: { placeholder: 'z. B. Zick, Tobias' },
    title: { placeholder: 'z. B. Moria, die Katastrophe mit Ansage' },
    containerTitle: { placeholder: 'z. B. Tages-Anzeiger' },
    published: { placeholder: 'z. B. 10.09.2020', hint: 'Datum der Ausgabe.' },
    pages: { placeholder: 'z. B. S. 7' },
  },
  'online-zeitung': {
    authors: { placeholder: 'z. B. Schulz, Matthias', hint: 'Steht oft unter dem Titel. Ohne Autor: Name der Redaktion.' },
    title: { placeholder: 'z. B. Die Bestie auf dem Drachenthron' },
    containerTitle: { placeholder: 'z. B. Der Spiegel', hint: 'Name der Zeitung oder des Newsportals.' },
    published: { placeholder: 'z. B. 14.04.2002' },
    url: { placeholder: 'z. B. https://www.spiegel.de/…' },
  },
  webseite: {
    authors: { placeholder: 'z. B. Greenspan, Jesse', hint: 'Leer lassen, wenn kein Autor genannt wird. Dann zählt der Name der Website.' },
    title: { placeholder: 'z. B. 6 Traitorous Cold War Spies' },
    siteName: { placeholder: 'z. B. History.com', hint: 'Name der Website oder der Organisation dahinter.' },
    published: { placeholder: 'z. B. 08.03.2016', hint: 'Veröffentlichungs- oder letztes Aktualisierungsdatum.' },
    url: { placeholder: 'z. B. https://www.history.com/news/6-traitorous-cold-war-spies' },
  },
  wikipedia: {
    title: { placeholder: 'z. B. Pest' },
    containerTitle: { placeholder: 'Wikipedia' },
    published: { placeholder: 'z. B. 26.07.2024', hint: 'Datum «Zuletzt bearbeitet» unten auf der Seite.' },
    url: { placeholder: 'z. B. https://de.wikipedia.org/wiki/Pest' },
  },
  'online-lexikon': { authors: { placeholder: 'z. B. Seiler, Roger' }, title: { placeholder: 'z. B. Pest' }, containerTitle: { placeholder: 'z. B. Historisches Lexikon der Schweiz' }, published: { placeholder: 'z. B. 27.09.2010' } },
  blog: { authors: { placeholder: 'z. B. Park, Sandra S.' }, title: { placeholder: 'z. B. Who Owns Your Genes? You Do' }, containerTitle: { placeholder: 'z. B. American Constitution Society Blog' }, published: { placeholder: 'z. B. 07.04.2010' } },
  'social-media': {
    authors: { placeholder: 'z. B. Obama, Barack', hint: 'Name der Person oder Organisation hinter dem Account.' },
    account: { placeholder: 'z. B. @BarackObama' },
    title: { placeholder: 'z. B. Four more years' },
    platform: { placeholder: 'z. B. Twitter' },
    published: { placeholder: 'z. B. 06.11.2012' },
  },
  ebook: { authors: { placeholder: 'z. B. Taylor, Anthea' }, title: { placeholder: 'z. B. Single Women in Popular Culture' }, subtitle: { placeholder: 'z. B. The Limits of Postfeminism' }, place: { placeholder: 'z. B. Basingstoke' }, publisher: { placeholder: 'z. B. Palgrave Macmillan' }, published: { placeholder: 'z. B. 2011' } },
  video: {
    authors: { placeholder: 'z. B. Thuman, Cameron', hint: 'Kanalname oder Person. Bei reinem Username nur diesen eintragen.' },
    title: { placeholder: 'z. B. Suspended in Snow' },
    published: { placeholder: 'z. B. 27.02.2024', hint: 'Hochladedatum, steht unter dem Video.' },
    url: { placeholder: 'z. B. https://www.youtube.com/watch?v=…' },
  },
  film: { authors: { placeholder: 'z. B. Adamson, Andrew' }, title: { placeholder: 'z. B. Shrek' }, publisher: { placeholder: 'z. B. Dream Works', hint: 'Produktionsfirma oder Verleih.' }, published: { placeholder: 'z. B. 2001' } },
  podcast: { authors: { placeholder: 'z. B. Tschirren, Jürg' }, title: { placeholder: 'z. B. Der hungrigen KI gehen die Daten aus' }, containerTitle: { placeholder: 'z. B. Digital Podcast' }, published: { placeholder: 'z. B. 24.05.2024' }, url: { placeholder: 'z. B. https://www.srf.ch/audio/…' } },
  bild: {
    authors: { placeholder: 'z. B. Cohen, Lester', hint: 'Fotograf/-in, wenn bekannt.' },
    title: { placeholder: 'z. B. Johnny Depp an der Public Enemies Premiere' },
    siteName: { placeholder: 'z. B. WireImage.com' },
    published: { placeholder: 'z. B. 23.06.2009', hint: 'Wann wurde das Foto aufgenommen?' },
  },
  ki: {
    aiName: { placeholder: 'z. B. ChatGPT', hint: 'Name des Tools: ChatGPT, Gemini, Claude, Perplexity …' },
    aiVersion: { placeholder: 'z. B. Version 3.5', hint: 'Steht meist im Chat oder in den Einstellungen.' },
  },
  hochschulschrift: { authors: { placeholder: 'z. B. Schmidt, Laetitia' }, title: { placeholder: 'z. B. Nähe und Distanz im professionellen Umfeld' }, thesisType: { placeholder: 'z. B. Bachelorarbeit' }, publisher: { placeholder: 'z. B. Hochschule für Soziale Arbeit Wallis' }, place: { placeholder: 'z. B. Siders' }, published: { placeholder: 'z. B. 2022' } },
  lexikonartikel: { authors: { placeholder: 'z. B. Nipperdey, Thomas' }, title: { placeholder: 'z. B. Antisemitismus' }, containerTitle: { placeholder: 'z. B. Geschichtliche Grundbegriffe' }, editors: { placeholder: 'z. B. Brunner, Otto' }, volume: { placeholder: 'z. B. 1' }, place: { placeholder: 'z. B. Stuttgart' }, publisher: { placeholder: 'z. B. Klett' }, published: { placeholder: 'z. B. 1972' }, pages: { placeholder: 'z. B. 129-153' } },
  musikalbum: { authors: { placeholder: 'z. B. Kiss' }, title: { placeholder: 'z. B. Creature of the Night' }, publisher: { placeholder: 'z. B. Casablanca Records' }, published: { placeholder: 'z. B. 1982' } },
  lied: { authors: { placeholder: 'z. B. Cash, Johnny' }, title: { placeholder: 'z. B. I’ve Been Everywhere' }, containerTitle: { placeholder: 'z. B. Unchained' }, publisher: { placeholder: 'z. B. Warner Bros. Records' }, published: { placeholder: 'z. B. 1996' } },
  radiobeitrag: { authors: { placeholder: 'z. B. Bitter, Sabine' }, title: { placeholder: 'z. B. Die Afrofranzosen zwischen Sarkozy und Royal' }, publisher: { placeholder: 'z. B. Radio DRS 2' }, containerTitle: { placeholder: 'z. B. Kontext' }, published: { placeholder: 'z. B. 03.05.2007' } },
  'tv-sendung': { authors: { placeholder: 'z. B. Ramser, Franziska' }, title: { placeholder: 'z. B. Tourismus am Limit' }, containerTitle: { placeholder: 'z. B. Rundschau' }, publisher: { placeholder: 'z. B. Schweizer Radio und Fernsehen SRF' }, published: { placeholder: 'z. B. 21.08.2024' } },
  serie: { title: { placeholder: 'z. B. Durch Meere getrennt' }, containerTitle: { placeholder: 'z. B. Bridgerton' }, platform: { placeholder: 'z. B. Netflix' }, published: { placeholder: 'z. B. 2020' } },
  game: { authors: { placeholder: 'z. B. Amaya, Daisuke', hint: 'Nur wenn eine Person genannt ist.' }, title: { placeholder: 'z. B. Grand Theft Auto IV' }, publisher: { placeholder: 'z. B. Rockstar Games' }, platform: { placeholder: 'z. B. PC Version' }, published: { placeholder: 'z. B. 2008' } },
  mail: { authors: { placeholder: 'z. B. Hut, Jörg' }, title: { placeholder: 'z. B. Schweizer Fernsehen' }, published: { placeholder: 'z. B. 10.01.2006', hint: 'Datum der Mail oder des Briefs.' } },
  interview: { authors: { placeholder: 'z. B. Schneider, Max', hint: 'Du selbst, wenn du das Interview geführt hast.' }, interviewee: { placeholder: 'z. B. Markus Müller' }, place: { placeholder: 'z. B. Zürich' }, published: { placeholder: 'z. B. 12.01.2009' } },
  gesetz: { title: { placeholder: 'z. B. Schweizerisches Strafgesetzbuch' }, published: { placeholder: 'z. B. 01.01.2024', hint: 'Datum der Fassung, die du benutzt hast.' } },
  foto: { authors: { placeholder: 'z. B. Muster, Vera' }, title: { placeholder: 'z. B. Der Haupteingang' }, place: { placeholder: 'z. B. Zürich' }, published: { placeholder: 'z. B. 10.03.2007' } },
  'foto-agentur': { authors: { placeholder: 'z. B. della Bella, Alessandro' }, title: { placeholder: 'z. B. Porträt von Dieter Meier vor dem Schweizer Rheinfall' }, publisher: { placeholder: 'z. B. Keystone' }, imageId: { placeholder: 'z. B. 167707454' }, published: { placeholder: 'z. B. 10.08.2012' } },
  grafik: { title: { placeholder: 'z. B. Unfälle der Eisenbahnen und verunfallte Personen 1970-2023' }, dataSource: { placeholder: 'z. B. Bundesamt für Statistik' }, published: { placeholder: 'z. B. 01.07.2024', hint: 'Datum der Datenquelle.' } },
};

export function helpFor(type: CitationType, spec: FieldSpec): FieldHelp {
  const key = String(spec.key);
  const b = base[key] ?? {};
  const o = overrides[type]?.[key] ?? {};
  return {
    placeholder: o.placeholder ?? b.placeholder,
    hint: spec.kind === 'date' ? (o.hint ?? b.hint) : (o.hint ?? spec.hint ?? b.hint),
  };
}

/** Kurzname für Platzhalter in der Vorschau: ohne Klammerzusätze. */
export function shortLabel(label: string): string {
  const s = label.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  return s || label;
}
