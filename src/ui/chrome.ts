import { h } from './dom';

export const REPO_URL = 'https://github.com/acceptable-vibecoding/kanti-baden-zitierhilfe-';
export const RULES_PDF = 'https://www.kanti-baden.ch/site/assets/files/8743/2025_zitierregeln.pdf';
export const DISCLAIMER = 'Inoffizielles Schülerprojekt – kein Angebot der Kantonsschule Baden';

export type PageId = 'zitieren' | 'hilfe' | 'datenschutz' | 'nutzungsbedingungen' | 'impressum';

const ext = { rel: 'noopener noreferrer', target: '_blank' };

/** Setzt Kopfzeile und Fusszeile um das Hauptelement. */
export function renderChrome(root: HTMLElement, page: PageId, main: HTMLElement): void {
  main.id = 'main';
  main.setAttribute('tabindex', '-1');
  const link = (href: string, label: string, id: PageId) =>
    h('a', { href, 'aria-current': page === id ? 'page' : undefined }, label);

  const header = h(
    'header',
    { class: 'site-header' },
    h('p', { class: 'notice-bar' }, h('span', { class: 'wrap' }, DISCLAIMER)),
    h(
      'div',
      { class: 'wrap head-row' },
      h(
        'div',
        { class: 'brand' },
        h('a', { href: 'index.html', class: 'brand-name' }, 'Zitierhilfe'),
        h('p', { class: 'brand-sub' }, 'nach den Zitierregeln der Kantonsschule Baden (2025)'),
      ),
      h('nav', { 'aria-label': 'Hauptnavigation', class: 'nav' }, link('index.html', 'Zitieren', 'zitieren'), link('hilfe.html', 'Hilfe', 'hilfe')),
    ),
  );

  const footer = h(
    'footer',
    { class: 'site-footer' },
    h(
      'div',
      { class: 'wrap' },
      h(
        'nav',
        { 'aria-label': 'Rechtliches und Links' },
        h(
          'ul',
          { class: 'footer-links' },
          h('li', null, link('datenschutz.html', 'Datenschutz', 'datenschutz')),
          h('li', null, link('nutzungsbedingungen.html', 'Nutzungsbedingungen', 'nutzungsbedingungen')),
          h('li', null, link('impressum.html', 'Impressum & Kontakt', 'impressum')),
          h('li', null, h('a', { href: REPO_URL, ...ext }, 'Quellcode')),
          h('li', null, h('a', { href: RULES_PDF, ...ext }, 'Offizielle Zitierregeln (PDF)')),
        ),
      ),
      h('p', { class: 'small muted' }, DISCLAIMER + '. Alle Angaben bitte mit der Originalquelle und den Vorgaben der Lehrperson abgleichen.'),
    ),
  );

  root.append(h('a', { class: 'skip', href: '#main' }, 'Zum Inhalt springen'), header, main, footer);
}
