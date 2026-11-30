/** Bekannte Nachrichtenseiten: Domain -> Anzeigename. Treffer gilt auch für Subdomains. */
export const NEWS_SITES: Record<string, string> = {
  'srf.ch': 'SRF',
  'rts.ch': 'RTS',
  'rsi.ch': 'RSI',
  'swissinfo.ch': 'SWI swissinfo.ch',
  'nzz.ch': 'Neue Zürcher Zeitung',
  'tagesanzeiger.ch': 'Tages-Anzeiger',
  'bernerzeitung.ch': 'Berner Zeitung',
  'derbund.ch': 'Der Bund',
  'bazonline.ch': 'Basler Zeitung',
  'bz.ch': 'bz Zeitung für die Region Basel',
  'aargauerzeitung.ch': 'Aargauer Zeitung',
  'luzernerzeitung.ch': 'Luzerner Zeitung',
  'tagblatt.ch': 'St. Galler Tagblatt',
  'limmattalerzeitung.ch': 'Limmattaler Zeitung',
  'watson.ch': 'watson',
  '20min.ch': '20 Minuten',
  'blick.ch': 'Blick',
  'srgssr.ch': 'SRG SSR',
  'republik.ch': 'Republik',
  'woz.ch': 'WOZ Die Wochenzeitung',
  'weltwoche.ch': 'Die Weltwoche',
  'handelszeitung.ch': 'Handelszeitung',
  'cash.ch': 'cash',
  'finews.ch': 'finews',
  'letemps.ch': 'Le Temps',
  'tdg.ch': 'Tribune de Genève',
  'lematin.ch': 'Le Matin',
  'keystone-sda.ch': 'Keystone-SDA',
  'spiegel.de': 'DER SPIEGEL',
  'zeit.de': 'DIE ZEIT',
  'faz.net': 'Frankfurter Allgemeine Zeitung',
  'sueddeutsche.de': 'Süddeutsche Zeitung',
  'welt.de': 'WELT',
  'taz.de': 'taz',
  'tagesschau.de': 'tagesschau',
  'zdf.de': 'ZDF',
  'handelsblatt.com': 'Handelsblatt',
  'stern.de': 'stern',
  'focus.de': 'FOCUS Online',
  'derstandard.at': 'DER STANDARD',
  'diepresse.com': 'Die Presse',
  'orf.at': 'ORF',
  'bbc.com': 'BBC',
  'bbc.co.uk': 'BBC',
  'theguardian.com': 'The Guardian',
  'nytimes.com': 'The New York Times',
  'washingtonpost.com': 'The Washington Post',
  'reuters.com': 'Reuters',
  'apnews.com': 'AP News',
  'cnn.com': 'CNN',
  'economist.com': 'The Economist',
  'ft.com': 'Financial Times',
  'wsj.com': 'The Wall Street Journal',
  'bloomberg.com': 'Bloomberg',
  'aljazeera.com': 'Al Jazeera',
  'lemonde.fr': 'Le Monde',
  'lefigaro.fr': 'Le Figaro',
  'dw.com': 'Deutsche Welle',
  'euronews.com': 'euronews',
};

export function newsSiteFor(host: string): { domain: string; name: string } | undefined {
  const h = host.toLowerCase().replace(/^www\./, '');
  for (const [d, name] of Object.entries(NEWS_SITES)) {
    if (h === d || h.endsWith('.' + d)) return { domain: d, name };
  }
  return undefined;
}

export const isNewsDomain = (host: string): boolean => !!newsSiteFor(host);

/** Anzeigename aus Domain: bekannte Medien mit richtigem Namen, sonst Host ohne "www.". */
export function siteNameFromDomain(host: string): string {
  const h = host.toLowerCase().replace(/^www\./, '');
  return newsSiteFor(h)?.name ?? h;
}
