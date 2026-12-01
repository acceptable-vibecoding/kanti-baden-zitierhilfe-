# Kanti Baden Zitierhilfe

Eine **inoffizielle**, kostenlose und nicht kommerzielle Web-App, die aus einem Link, einer DOI oder einer ISBN Quellenangaben nach den Zitierregeln der Kantonsschule Baden vorschlägt (Fussnote/Kurzbeleg und Quellenverzeichnis-Eintrag).

**Live:** https://acceptable-vibecoding.github.io/kanti-baden-zitierhilfe-/

> **Inoffiziell:** Dieses Projekt ist kein Angebot der Kantonsschule Baden und steht in keiner Verbindung zur Schule. Es werden keine Logos der Schule verwendet. Die Angaben sind Vorschläge ohne Gewähr; prüfe sie immer mit den offiziellen Regeln und den Vorgaben deiner Lehrperson.

## Funktionen

- Link, DOI oder ISBN einfügen und Angaben automatisch abrufen
- Vorschlag für Fussnote (Kurzbeleg) und Quellenverzeichnis-Eintrag, alle Felder von Hand korrigierbar
- Quellenverzeichnis mit alphabetischer Sortierung, lokal im Browser gespeichert
- Optionales Bookmarklet für Seiten, die sich über Proxy-Dienste nicht lesen lassen
- Kein Konto, keine Cookies, kein Tracking, keine Werbung

## Benutzung

1. Link, DOI oder ISBN einfügen.
2. Angaben prüfen und bei Bedarf korrigieren.
3. Kopieren und in die Arbeit bzw. ins Quellenverzeichnis übernehmen.

Mehr dazu in der Hilfe der App.

## Datenschutz in Kürze

- Kein eigener Server, keine Konten, keine Cookies, kein Tracking, keine Schriften/CDNs von Dritten.
- Bei einer Abfrage sendet **dein Browser** den Link/die DOI/ISBN direkt an Drittdienste (Crossref, doi.org, DataCite, arXiv, Open Library, Google Books, Wikipedia, noembed.com, YouTube/Vimeo oEmbed sowie öffentliche Proxy-Dienste wie allorigins.win, microlink.io, codetabs.com). Diese sehen die Eingabe und deine IP-Adresse. Die vollständige Liste steht in `src/metadata/proxies.ts`.
- Das Quellenverzeichnis liegt nur im localStorage deines Browsers («Alle löschen» entfernt es).
- Hosting: GitHub Pages.

Details: `src/content/datenschutz.html` bzw. die Datenschutzerklärung in der App.

## Entwicklung

Voraussetzung: Node.js und npm.

```bash
npm install
npm run dev         # Entwicklungsserver
npm test            # Unit-Tests (Vitest)
npm run typecheck   # TypeScript-Prüfung
npm run build       # Produktions-Build nach dist/
npm run test:e2e    # Build + End-to-End-Tests (Playwright, Netzwerk mit Fixtures simuliert, inkl. axe-Barrierefreiheitsprüfung)
NODE_USE_ENV_PROXY=1 npx tsx scripts/live-qa.ts   # viele echte Eingaben gegen die Live-Dienste
```

### Projektstruktur

- `src/metadata/`: Abfrage und Auswertung der Metadaten (Dienste, Proxys, DOI/ISBN/Web)
- `src/citation/`: Formatierung nach den Zitierregeln (Fussnote, Quellenverzeichnis)
- `src/ui/`: Oberfläche der App
- `src/content/`: Texte (Datenschutz, Nutzungsbedingungen, Impressum, Hilfe) als HTML-Fragmente
- `tests/`: Tests

### Eigenen Proxy verwenden

Öffentliche Gratis-Proxys sind unzuverlässig. Du kannst beim Build einen eigenen Proxy (z. B. einen kleinen Cloudflare Worker) angeben, der dann zuerst verwendet wird:

```bash
VITE_PAGE_PROXY="https://mein-worker.example.workers.dev/?url={url}" npm run build
```

`{url}` wird durch die URL-kodierte Zieladresse ersetzt. Der Proxy muss den Seiten-HTML mit passenden CORS-Headern (`Access-Control-Allow-Origin`) zurückgeben. Vergiss nicht, den Datenschutztext anzupassen, wenn du die App selbst betreibst.

## Mitmachen

Fehler, Wünsche und Fragen bitte als [Issue](https://github.com/acceptable-vibecoding/kanti-baden-zitierhilfe-/issues). Pull Requests sind willkommen; bitte vorher kurz ein Issue eröffnen und Tests (`npm test`, `npm run typecheck`) laufen lassen. Sicherheitsprobleme: siehe [SECURITY.md](SECURITY.md).

## Zitierregeln und Quellen

Die Formatierung beruht auf den öffentlich zugänglichen «Zitierregeln. Alles, was man dazu wissen muss» (5. Auflage 2025) der Mediothek der Kantonsschule Baden: https://www.kanti-baden.ch/site/assets/files/8743/2025_zitierregeln.pdf. Das Dokument wird nicht kopiert; die App setzt die Regeln um und verweist auf das Original. Das Design ist nur von der Website der Schule inspiriert. Alle Namen und Marken gehören ihren Inhabern.

## Lizenz

[MIT](LICENSE), Copyright (c) 2026 Die Mitwirkenden der Kanti Baden Zitierhilfe. Die Lizenz gilt für den Code, nicht für die Zitierregeln der Kantonsschule Baden.

## English summary

An unofficial, free, non-commercial static web app (German UI) that turns a URL, DOI or ISBN into citations following the citation rules of Kantonsschule Baden (Switzerland). It is not affiliated with the school. There is no backend, no accounts, no cookies and no tracking; the browser queries third-party services directly (Crossref, OpenLibrary, Wikipedia, public CORS proxies, etc.), which see the entered link and the user's IP address. The source list is stored only in the browser's localStorage. Development: `npm install`, `npm run dev|test|build|typecheck`. A custom page proxy can be set via `VITE_PAGE_PROXY`. Licensed under MIT.
