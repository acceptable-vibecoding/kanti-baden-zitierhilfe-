export type SourceType =
  | 'webseite'
  | 'online-zeitung'
  | 'zeitschriftenartikel'
  | 'buch'
  | 'sammelband-beitrag'
  | 'wikipedia'
  | 'video'
  | 'podcast'
  | 'bild'
  | 'andere';

export interface Person {
  family: string;
  given?: string;
  isOrganization?: boolean;
}

export interface DateParts {
  year?: number;
  month?: number;
  day?: number;
}

export interface SourceData {
  type: SourceType;
  title?: string;
  subtitle?: string;
  authors: Person[];
  editors?: Person[];
  containerTitle?: string; // Zeitung/Zeitschrift/Website-Name/Sammelband
  publisher?: string;
  place?: string;
  edition?: string;
  published?: DateParts;
  updated?: DateParts;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  isbn?: string;
  url?: string;
  accessed: { year: number; month: number; day: number };
  siteName?: string;
  duration?: string;
  platform?: string;
  warnings: string[]; // deutsche Hinweise für Nutzer
  confidence: Record<string, 'high' | 'low'>; // pro Feld
}
