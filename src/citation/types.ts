import type { DateParts, Person, SourceData, SourceType } from '../types';

/**
 * Quellentypen der Zitierhilfe (Kanti Baden, 5. Auflage 2025, Fussnoten-Variante).
 *
 * `SourceType` aus ../types deckt nicht alle Regeln ab. Fehlend sind:
 *   sammelband, zeitungsartikel, online-lexikon, blog, social-media, ebook, film, ki.
 * Diese werden hier lokal ergaenzt (types.ts wird nicht veraendert).
 */
export type CitationType =
  | 'buch'
  | 'sammelband'
  | 'sammelband-beitrag'
  | 'zeitschriftenartikel' // print oder online (online, sobald url/doi gesetzt)
  | 'zeitungsartikel' // Print
  | 'online-zeitung' // Medienartikel im Web (3.3)
  | 'webseite' // mit/ohne Autor (3.1/3.2)
  | 'wikipedia' // 3.2
  | 'online-lexikon' // 3.7
  | 'blog'
  | 'social-media'
  | 'ebook'
  | 'video' // YouTube/Vimeo (6.4)
  | 'film' // 6.1
  | 'podcast'
  | 'bild' // Bild/Foto aus dem Web (4.3)
  | 'ki'
  | 'hochschulschrift'
  | 'lexikonartikel' // Print
  | 'musikalbum'
  | 'lied'
  | 'radiobeitrag'
  | 'tv-sendung'
  | 'serie' // Streaming
  | 'game'
  | 'mail' // Brief / E-Mail
  | 'interview'
  | 'gesetz' // nur Fussnote
  | 'foto' // 4.1
  | 'foto-agentur' // 4.2
  | 'grafik'; // 4.4 selbsterstellte Grafik

/** Zusatzfelder, die SourceData nicht kennt. */
export interface CitationExtras {
  /** Social Media: Account-Name, z.B. "@BarackObama" */
  account?: string;
  /** Social Media ohne Titel: Text des Beitrags (fuer die automatische «…»-Kurzform) */
  postText?: string;
  /** Film: Produktionsland */
  country?: string;
  /** KI: Name des Tools, z.B. "ChatGPT" */
  aiName?: string;
  /** KI: Version, z.B. "Version 3.5" oder "3.5" oder "Pro Version" */
  aiVersion?: string;
  /** KI: wörtlicher Prompt */
  prompt?: string;
  /** KI: Art der Uebernahme, z.B. "Antwort als Inspiration verwendet." */
  usage?: string;
  /** Hochschulschrift: Art, z.B. "Bachelorarbeit" (Hochschule/Universität -> publisher) */
  thesisType?: string;
  /** Serie: Staffel / Folge */
  season?: string;
  episode?: string;
  /** Serie: Drehbuch und Produktion / Regie (Personen) */
  writers?: Person[];
  producers?: Person[];
  /** Serie: Rolle der Produktion, z.B. "Produzentin" oder "Regisseur/-in" */
  producerRole?: string;
  /** Brief/E-Mail: "Mail" (Standard) oder "Brief" */
  correspondence?: string;
  /** Interview: befragte Person (Vorname Nachname); Interviewer = authors; Ort -> place */
  interviewee?: Person;
  /** Foto: Ort der Aufnahme (z.B. "Kunsthaus Zürich"); Ort des Fotografen -> place */
  shotLocation?: string;
  /** Bildagentur: Bildidentifikationsnummer (Agentur -> publisher) */
  imageId?: string;
  /** Grafik: konkrete Datenquelle */
  dataSource?: string;
  /** Gesetz: Fundstelle (z.B. "§ 123 Absatz 1"), Abkürzung (z.B. "StGB"), "Vgl." voranstellen */
  lawRef?: string;
  lawAbbr?: string;
  vgl?: boolean;
  /** KI: Datum der Kommunikation (Fallback: published, dann accessed) */
  communicationDate?: DateParts;
}

/**
 * Eingabe fuer die Formatierung. Jede `SourceData` ist direkt verwendbar;
 * alle Felder ausser `authors` sind optional, damit auch Teil-Daten aus
 * einem Korrekturformular formatiert werden koennen.
 */
export type CitationData = Partial<Omit<SourceData, 'type' | 'accessed'>> & {
  type?: SourceType | CitationType;
  accessed?: { year: number; month: number; day: number };
} & CitationExtras;

export interface CitationOutput {
  /** Reiner Text, endet mit genau einem Punkt (bzw. ?/!). */
  text: string;
  /** HTML-escapete Variante von `text` (&, <, >, ", '). */
  html: string;
  /** Deutsche Hinweise (fehlende Pflichtfelder, Ersatzwerte wie o.J.). */
  warnings: string[];
}

export interface EntryOptions {
  /** Nur Typ 'bild': Abbildungsnummer ("Abb. 3: ..."), Standard 1. */
  figureNumber?: number;
}

export interface FootnoteOptions extends EntryOptions {
  /** Stichwort (praegnantes Wort aus dem Titel). Standard: suggestKeyword(title). */
  keyword?: string;
  /** Seitenangabe, z.B. "24", "24-26", "24f.", "Abs. 2". */
  pages?: string;
  /** Nur KI: Prompt in der Fussnote auf diese Wortzahl kuerzen (Standard 8, danach " [...]"). */
  promptWords?: number;
}

export type FieldKind =
  | 'text'
  | 'persons'
  | 'date'
  | 'pages'
  | 'url'
  | 'longtext';

export interface FieldSpec {
  /** Schluessel in CitationData */
  key: keyof CitationData;
  /** Deutsche Beschriftung */
  label: string;
  required: boolean;
  kind: FieldKind;
  hint?: string;
}

export type { DateParts, Person };
