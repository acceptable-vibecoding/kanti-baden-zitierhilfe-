import type { CitationType, FieldSpec } from './types';

const F = (
  key: FieldSpec['key'],
  label: string,
  required: boolean,
  kind: FieldSpec['kind'] = 'text',
  hint?: string,
): FieldSpec => (hint ? { key, label, required, kind, hint } : { key, label, required, kind });

const AUTHORS = (req = true) => F('authors', 'Autor/-in (Nachname, Vorname)', req, 'persons', 'Mehrere Personen möglich; bei Organisationen nur den Namen eintragen.');
const TITLE = F('title', 'Titel', true);
const SUBTITLE = F('subtitle', 'Untertitel', false);
const PLACE = F('place', 'Erscheinungsort', false, 'text', 'Fehlt der Ort, wird "o.O." eingesetzt.');
const PUBLISHER = F('publisher', 'Verlag', false);
const EDITION = F('edition', 'Auflage', false, 'text', 'Wird erst ab der 2. Auflage angegeben.');
const YEAR = F('published', 'Erscheinungsjahr', false, 'date', 'Fehlt das Jahr, wird "o.J." eingesetzt.');
const URL = F('url', 'URL', true, 'url');
const PUBDATE = (req = false) => F('published', 'Veröffentlichungsdatum', req, 'date', 'TT.MM.JJJJ; falls unbekannt, "o.J."');
const ACCESSED = F('accessed', 'Abrufdatum', true, 'date');

/**
 * Welche Felder pro Quellentyp im Korrekturformular angezeigt werden.
 * Reihenfolge = Anzeigereihenfolge. `required: true` = ohne dieses Feld ist der
 * Eintrag unvollständig (die Formatierer geben dann eine Warnung zurück).
 */
const BASE_FIELDS: Partial<Record<CitationType, FieldSpec[]>> = {
  buch: [AUTHORS(), TITLE, SUBTITLE, PLACE, PUBLISHER, YEAR, EDITION],
  sammelband: [
    F('editors', 'Herausgeber/-in (Hg.)', true, 'persons'),
    TITLE, SUBTITLE, PLACE, PUBLISHER, YEAR, EDITION,
  ],
  'sammelband-beitrag': [
    AUTHORS(),
    F('title', 'Titel des Beitrags', true),
    SUBTITLE,
    F('containerTitle', 'Titel des Sammelbandes', true, 'text', 'Mit Untertitel: "Titel. Untertitel"'),
    F('editors', 'Herausgeber/-in (Hg.)', true, 'persons'),
    PLACE, PUBLISHER, YEAR, EDITION,
    F('pages', 'Seitenangabe des Beitrags', true, 'pages', 'z.B. 301-316'),
  ],
  zeitschriftenartikel: [
    AUTHORS(), TITLE, SUBTITLE,
    F('containerTitle', 'Titel der Zeitschrift', true),
    F('volume', 'Band / Jahrgang', false, 'text', 'z.B. 56 oder "Jg. 51"'),
    F('issue', 'Nummer / Heft', false, 'text', 'z.B. 4'),
    F('published', 'Erscheinungsjahr', true, 'date'),
    F('pages', 'Seitenangabe des Artikels', false, 'pages', 'z.B. 216-226'),
    F('doi', 'DOI (nur Online-Artikel)', false),
    F('url', 'URL (nur Online-Artikel)', false, 'url'),
    F('accessed', 'Abrufdatum (nur bei URL)', false, 'date'),
  ],
  zeitungsartikel: [
    AUTHORS(), TITLE, SUBTITLE,
    F('containerTitle', 'Name der Zeitung', true),
    F('published', 'Erscheinungsdatum', true, 'date'),
    F('pages', 'Seitenangabe', false, 'pages'),
  ],
  'online-zeitung': [
    AUTHORS(), TITLE, SUBTITLE,
    F('containerTitle', 'Name der Publikation', true),
    PUBDATE(true), URL, ACCESSED,
  ],
  webseite: [
    AUTHORS(false), TITLE, SUBTITLE,
    F('siteName', 'Name der Website / Organisation', false, 'text', 'Ohne Autor/-in wird der Name der Website verwendet.'),
    PUBDATE(), URL, ACCESSED,
  ],
  wikipedia: [
    F('title', 'Titel des Eintrags', true),
    F('containerTitle', 'Name der Website', false, 'text', 'Standard: Wikipedia'),
    PUBDATE(true), URL, ACCESSED,
  ],
  'online-lexikon': [
    AUTHORS(), TITLE, SUBTITLE,
    F('containerTitle', 'Titel des Lexikons', true),
    PUBDATE(true), URL, ACCESSED,
  ],
  blog: [
    AUTHORS(), TITLE,
    F('containerTitle', 'Name des Blogs', true),
    PUBDATE(true), URL, ACCESSED,
  ],
  'social-media': [
    AUTHORS(), F('account', 'Account-Name', false, 'text', 'z.B. @BarackObama'),
    F('title', 'Titel / Text des Beitrags', false, 'longtext', 'Ohne Titel: die ersten Wörter gefolgt von «…»'),
    F('postText', 'Text des Beitrags (für Kurzform)', false, 'longtext'),
    F('platform', 'Plattform', true, 'text', 'z.B. Instagram, Twitter'),
    PUBDATE(true), URL, ACCESSED,
  ],
  ebook: [
    AUTHORS(), TITLE, SUBTITLE, PLACE, PUBLISHER, YEAR, EDITION,
    F('isbn', 'ISBN', false),
    F('doi', 'DOI', false),
    F('url', 'URL (nur Buch im Web)', false, 'url'),
    F('accessed', 'Abrufdatum (nur bei URL)', false, 'date'),
  ],
  video: [
    F('authors', 'Username / Kanal (Nachname, Vorname)', true, 'persons', 'Bei reinem Username nur diesen eintragen.'),
    TITLE, PUBDATE(true), URL, ACCESSED,
  ],
  film: [
    F('authors', 'Regie (Nachname, Vorname)', true, 'persons'),
    TITLE, SUBTITLE,
    F('publisher', 'Anbieter (Produktionsfirma)', true),
    F('country', 'Produktionsland', true),
    F('published', 'Erscheinungsjahr', true, 'date'),
  ],
  podcast: [
    AUTHORS(), F('title', 'Titel des Podcastbeitrags', true),
    F('containerTitle', 'Titel des Podcasts', true),
    PUBDATE(true), URL, ACCESSED,
  ],
  bild: [
    F('authors', 'Fotograf/-in (Nachname, Vorname)', false, 'persons'),
    F('title', 'Titel oder Beschreibung des Bildes', true),
    F('siteName', 'Website / Agentur', false),
    F('published', 'Aufnahmedatum', false, 'date'),
    URL, ACCESSED,
  ],
  ki: [
    F('aiName', 'Name der KI', true, 'text', 'z.B. ChatGPT'),
    F('aiVersion', 'Version', true, 'text', 'z.B. Version 3.5'),
    F('prompt', 'Prompt (wörtlich)', true, 'longtext'),
    F('communicationDate', 'Datum der Kommunikation', true, 'date'),
    F('usage', 'Art der Übernahme', true, 'longtext', 'z.B. Antwort als Inspiration verwendet.'),
  ],
};

const PLAIN_PERSONS = (key: 'writers' | 'producers', label: string) => F(key, label, false, 'persons');

const EXTRA_FIELDS = {
  hochschulschrift: [
    AUTHORS(), TITLE, SUBTITLE,
    F('thesisType', 'Art der Arbeit', true, 'text', 'z.B. Bachelorarbeit, Masterarbeit, Dissertation'),
    F('publisher', 'Hochschule / Universität', true),
    F('place', 'Ort', true),
    F('published', 'Jahr', true, 'date'),
  ],
  lexikonartikel: [
    AUTHORS(), F('title', 'Titel des Artikels', true),
    F('containerTitle', 'Titel des Lexikons', true, 'text', 'Mit Untertitel: "Titel. Untertitel"'),
    F('editors', 'Herausgeber/-in (Hg.)', false, 'persons'),
    F('volume', 'Band', false, 'text', 'z.B. 1 oder "Bd. 1"'),
    PLACE, PUBLISHER, F('published', 'Erscheinungsjahr', true, 'date'),
    F('pages', 'Seiten- oder Spaltenangabe des Artikels', true, 'pages', 'z.B. 129-153'),
  ],
  musikalbum: [
    AUTHORS(), F('title', 'Albumtitel', true),
    F('publisher', 'Plattenfirma / Label', true),
    F('published', 'Erscheinungsjahr', true, 'date'),
  ],
  lied: [
    AUTHORS(), F('title', 'Songtitel', true),
    F('containerTitle', 'Albumtitel', true),
    F('publisher', 'Plattenfirma / Label', true),
    F('published', 'Erscheinungsjahr', true, 'date'),
  ],
  radiobeitrag: [
    AUTHORS(), F('title', 'Titel des Beitrags', true),
    F('publisher', 'Sender oder Quelle', true, 'text', 'z.B. Radio DRS 2'),
    F('containerTitle', 'Name der Sendung', false),
    F('published', 'Sendedatum', true, 'date'),
  ],
  'tv-sendung': [
    AUTHORS(), F('title', 'Titel der Folge', true),
    F('containerTitle', 'Name der Sendung', true),
    F('publisher', 'Sender', true),
    F('published', 'Sendedatum', true, 'date'), URL, ACCESSED,
  ],
  serie: [
    F('title', 'Folgentitel', true),
    PLAIN_PERSONS('writers', 'Drehbuch (Nachname, Vorname)'),
    PLAIN_PERSONS('producers', 'Produktion / Regie (Nachname, Vorname)'),
    F('producerRole', 'Rolle der Produktion', false, 'text', 'z.B. Produzentin oder Regisseur/-in'),
    F('containerTitle', 'Serientitel', true),
    F('season', 'Staffel', false), F('episode', 'Folge', false),
    F('platform', 'Streamingplattform', true, 'text', 'z.B. Netflix'),
    F('published', 'Erscheinungsjahr', true, 'date'), ACCESSED,
  ],
  game: [
    AUTHORS(false), TITLE,
    F('publisher', 'Produktionsfirma', true),
    F('platform', 'Plattform / Version', false, 'text', 'z.B. PC Version oder Onlineversion'),
    F('published', 'Erscheinungsjahr', true, 'date'),
    F('url', 'URL (nur Online-Game)', false, 'url'),
    F('accessed', 'Abrufdatum (nur bei URL)', false, 'date'),
  ],
  mail: [
    F('authors', 'Absender/-in (Nachname, Vorname)', true, 'persons'),
    F('title', 'Titel / Thema', true),
    F('correspondence', 'Art', false, 'text', '"Mail" (Standard) oder "Brief"'),
    F('published', 'Datum', true, 'date'),
  ],
  interview: [
    F('authors', 'Interviewer/-in (Nachname, Vorname)', true, 'persons'),
    F('interviewee', 'Befragte Person', true, 'persons', 'Vorname und Nachname'),
    F('place', 'Ort des Interviews', true),
    F('published', 'Datum des Interviews', true, 'date'),
  ],
  gesetz: [
    F('title', 'Offizieller Titel des Gesetzes', false),
    F('lawAbbr', 'Abkürzung', true, 'text', 'z.B. StGB'),
    F('lawRef', 'Fundstelle', true, 'text', 'z.B. § 123 Absatz 1'),
    F('vgl', 'Mit "Vgl." beginnen (indirektes Zitat)', false),
    F('published', 'Datum der benutzten Fassung', false, 'date'),
  ],
  foto: [
    F('authors', 'Fotograf/-in (Nachname, Vorname)', true, 'persons'),
    F('title', 'Beschreibung oder Titel der Fotografie', true),
    F('shotLocation', 'Ort der Aufnahme (Motiv)', false, 'text', 'z.B. Kunsthaus Zürich'),
    F('place', 'Ort, an dem aufgenommen wurde', true),
    F('published', 'Aufnahmedatum', true, 'date'),
  ],
  'foto-agentur': [
    F('authors', 'Fotograf/-in (Nachname, Vorname)', true, 'persons'),
    F('title', 'Titel oder Beschreibung des Bildes', true),
    F('publisher', 'Bildagentur', true),
    F('imageId', 'Bildidentifikationsnummer', true),
    F('published', 'Aufnahmedatum', true, 'date'),
  ],
  grafik: [
    F('title', 'Beschreibung der Abbildung', true),
    F('dataSource', 'Datenquelle', true, 'text', 'z.B. Bundesamt für Statistik'),
    PUBDATE(true), URL, ACCESSED,
  ],
} satisfies Partial<Record<CitationType, FieldSpec[]>>;

export const FIELDS_BY_TYPE = { ...BASE_FIELDS, ...EXTRA_FIELDS } as Record<CitationType, FieldSpec[]>;

export const TYPE_LABELS: Record<CitationType, string> = {
  buch: 'Buch',
  sammelband: 'Sammelband (Hg.)',
  'sammelband-beitrag': 'Beitrag in einem Sammelband',
  zeitschriftenartikel: 'Zeitschriftenartikel (Print/Online)',
  zeitungsartikel: 'Zeitungsartikel (Print)',
  'online-zeitung': 'Zeitungsartikel online',
  webseite: 'Webseite',
  wikipedia: 'Wikipedia',
  'online-lexikon': 'Artikel in Online-Lexikon',
  blog: 'Blog',
  'social-media': 'Social-Media-Beitrag',
  ebook: 'E-Book',
  video: 'Video (YouTube/Vimeo)',
  film: 'Film',
  podcast: 'Podcast',
  bild: 'Bild / Foto aus dem Internet',
  ki: 'KI-Tool (ChatGPT & Co.)',
  hochschulschrift: 'Hochschulschrift (unveröffentlicht)',
  lexikonartikel: 'Lexikonartikel (Print)',
  musikalbum: 'Musikalbum',
  lied: 'Einzelnes Lied',
  radiobeitrag: 'Radiobeitrag',
  'tv-sendung': 'TV-Sendung',
  serie: 'Serie auf Streamingplattform',
  game: 'Game',
  mail: 'Brief / E-Mail',
  interview: 'Interview',
  gesetz: 'Gesetz / Rechtsnorm (nur Fussnote)',
  foto: 'Eigene Fotografie',
  'foto-agentur': 'Fotografie von Bildagentur',
  grafik: 'Selbsterstellte Grafik',
};

export interface TypeGroup {
  label: string;
  types: CitationType[];
}

/** Gruppen für <select> mit <optgroup>; per Link erkennbare Typen zuerst. */
export const TYPE_GROUPS: TypeGroup[] = [
  {
    label: 'Aus dem Internet (per Link)',
    types: ['webseite', 'wikipedia', 'online-zeitung', 'online-lexikon', 'blog', 'social-media', 'video', 'podcast', 'tv-sendung', 'bild'],
  },
  {
    label: 'Gedruckte Publikationen',
    types: ['buch', 'ebook', 'sammelband', 'sammelband-beitrag', 'zeitschriftenartikel', 'zeitungsartikel', 'lexikonartikel', 'hochschulschrift'],
  },
  { label: 'Abbildungen', types: ['foto', 'foto-agentur', 'grafik'] },
  { label: 'Audio und Video', types: ['musikalbum', 'lied', 'radiobeitrag', 'film', 'serie', 'game'] },
  { label: 'KI', types: ['ki'] },
  { label: 'Andere Quellen', types: ['mail', 'interview', 'gesetz'] },
];

/** Typen, bei denen die Fussnote eine Seitenangabe trägt. */
export const FOOTNOTE_TAKES_PAGES: ReadonlySet<CitationType> = new Set<CitationType>([
  'buch', 'sammelband', 'sammelband-beitrag', 'zeitschriftenartikel', 'zeitungsartikel', 'ebook',
]);

/** Typen, bei denen die Fussnote ein Stichwort braucht (sonst Titel bzw. KI-Prompt-Kurzform). */
export const FOOTNOTE_TAKES_KEYWORD: ReadonlySet<CitationType> = new Set<CitationType>([
  'buch', 'sammelband', 'sammelband-beitrag', 'zeitschriftenartikel', 'zeitungsartikel', 'ebook',
  'online-zeitung', 'blog', 'online-lexikon', 'social-media', 'video', 'podcast', 'film', 'webseite',
]);
