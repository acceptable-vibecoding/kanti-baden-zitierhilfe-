/**
 * Konfiguration aller externen Dienste, die der Browser anfragt – zentral an einer Stelle.
 *
 * DATENSCHUTZ: Jeder hier aufgeführte Dienst sieht die angefragte Adresse (und die IP der
 * Nutzer:innen). Das muss in der UI-Datenschutzhinweis-Box erwähnt werden. Es werden keine Cookies
 * gesetzt, keine Schlüssel/Konten verwendet und keine eigenen Header gesendet (damit keine
 * CORS-Preflight-Anfragen nötig sind).
 *
 * CORS-Status: siehe Kommentare. "verifiziert" = per curl mit Origin-Header geprüft;
 * "bekannt" = aus Dokumentation/Erfahrung (in der Entwicklungsumgebung nicht erreichbar).
 */

export type PageProxyKind = 'raw' | 'microlink';

export interface PageProxy {
  id: string;
  kind: PageProxyKind;
  build: (target: string) => string;
  note: string;
}

/** Zeitlimit pro Anfrage (ms). */
export const REQUEST_TIMEOUT_MS = 8000;
/** Gesamtbudget für die ganze Proxy-Kette einer Seite (ms). */
export const PAGE_TOTAL_BUDGET_MS = 22000;
/**
 * "Hedging": Ist der aktuelle Dienst nach dieser Zeit noch nicht fertig, wird zusätzlich schon der
 * nächste gefragt (der erste brauchbare Treffer gewinnt). Das kostet etwas Datenschutz (die Adresse
 * geht an zwei Dienste), spart aber Wartezeit, weil Gratis-Proxys oft 5–20 s brauchen.
 */
export const HEDGE_DELAY_MS = 3500;
/**
 * Gesamtbudget für die optionale Datums-Ergänzung bei Video-Links (ms). Die Watch-Seite wird nur für
 * Datum/Dauer geholt; danach wird spätestens mit oEmbed-Daten (ohne Datum) weitergemacht.
 */
export const VIDEO_DATE_BUDGET_MS = 6000;
/** Maximale HTML-Grösse, die geparst wird (Zeichen). */
export const MAX_HTML_CHARS = 1_500_000;

/**
 * Optionaler eigener Proxy (z. B. ein kleiner Cloudflare Worker), gesetzt beim Build mit
 * VITE_PAGE_PROXY="https://mein-worker.example.workers.dev/?url={url}". Wird dann zuerst verwendet.
 * Das ist die zuverlässigste Variante, da alle öffentlichen Gratis-Proxys unzuverlässig sind.
 */
const CUSTOM = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_PAGE_PROXY;

/**
 * Reihenfolge = Priorität.
 *
 * Gemessen am 30.11.2026 aus der Entwicklungsumgebung (curl mit Origin-Header):
 *  - api.allorigins.win/raw: Access-Control-Allow-Origin vorhanden, aber sehr langsam (4–21 s) und
 *    oft 500/520/522 -> bleibt wegen fehlender Alternativen als erste Wahl, mit Hedging.
 *  - api.microlink.io: ACAO "*", schnell (~1–2 s), liefert Titel/Autor/Publisher/Datum als JSON.
 *    Gratis-Kontingent: ~50 Anfragen/Tag/IP (danach 429 "ERATE"); eine ganze Schule hinter einer
 *    IP teilt sich das Kontingent. Deshalb nur Fallback bzw. Hedge.
 *  - corsproxy.io: verlangt seit 2025 einen API-Schlüssel (HTTP 401) -> entfernt.
 *  - api.codetabs.com: CORS bekannt, in der Entwicklungsumgebung gesperrt (nicht verifiziert);
 *    als dritte Option belassen.
 */
export const PAGE_PROXIES: PageProxy[] = [
  ...(CUSTOM
    ? [
        {
          id: 'custom',
          kind: 'raw' as const,
          build: (t: string) => CUSTOM.replace('{url}', encodeURIComponent(t)),
          note: 'Eigener Proxy (VITE_PAGE_PROXY).',
        },
      ]
    : []),
  {
    id: 'allorigins',
    kind: 'raw',
    build: (t) => `https://api.allorigins.win/raw?url=${encodeURIComponent(t)}`,
    note: 'Gratis, ohne Schlüssel, ACAO vorhanden; langsam und unzuverlässig.',
  },
  {
    id: 'microlink',
    kind: 'microlink',
    build: (t) => `https://api.microlink.io/?url=${encodeURIComponent(t)}`,
    note: 'JSON-Metadaten, ACAO *, schnell; ~50 Anfragen/Tag/IP gratis.',
  },
  {
    id: 'codetabs',
    kind: 'raw',
    build: (t) => `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(t)}`,
    note: 'Gratis, CORS bekannt (nicht verifiziert); Ratenlimit.',
  },
];

/** DOI-Auflösung (Reihenfolge = Priorität). */
export const CROSSREF_WORKS = 'https://api.crossref.org/works/'; // CORS: * (verifiziert)
export const DOI_ORG = 'https://doi.org/'; // CORS verifiziert (spiegelt Origin, Preflight für Accept ok); Content Negotiation: Accept: application/vnd.citationstyles.csl+json
export const DATACITE_DOIS = 'https://api.datacite.org/dois/'; // CORS: * laut DataCite-Doku (in der Entwicklungsumgebung gesperrt, nicht verifiziert)

/** ISBN. */
export const OPENLIBRARY_BOOKS = 'https://openlibrary.org/api/books'; // CORS: * (verifiziert)
export const GOOGLE_BOOKS = 'https://www.googleapis.com/books/v1/volumes'; // CORS: verifiziert (spiegelt Origin); ohne Schlüssel knappes Tageskontingent (429 möglich)

/** arXiv (ohne CORS-Garantie, deshalb nur dritte Wahl nach DataCite und doi.org). */
export const ARXIV_API = 'https://export.arxiv.org/api/query'; // CORS: KEIN Access-Control-Allow-Origin (verifiziert) -> im Browser meist nutzlos

/** Wikipedia: REST-API, CORS: * (verifiziert); Browser-Anfragen unterliegen dem Ratenlimit pro IP. `{lang}` wird ersetzt. */
export const wikipediaSummary = (lang: string, title: string) =>
  `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;

/** oEmbed: noembed (ACAO *, verifiziert) zuerst; youtube.com/oembed spiegelt den Origin (verifiziert), vimeo.com/api/oembed.json ACAO * (verifiziert). */
export const OEMBED_ENDPOINTS: Record<'youtube' | 'vimeo', ((u: string) => string)[]> = {
  youtube: [
    (u) => `https://noembed.com/embed?url=${encodeURIComponent(u)}`,
    (u) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(u)}`,
  ],
  vimeo: [
    (u) => `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(u)}`,
    (u) => `https://noembed.com/embed?url=${encodeURIComponent(u)}`,
  ],
};
