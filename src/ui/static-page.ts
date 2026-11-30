import '../styles/main.css';
import { h } from './dom';
import { renderChrome, type PageId } from './chrome';
import { bookmarkletSection } from './bookmarklet-ui';

const fragments = import.meta.glob('../content/*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const PAGES: PageId[] = ['hilfe', 'datenschutz', 'nutzungsbedingungen', 'impressum'];

function init(): void {
  const page = document.body.dataset.page as PageId | undefined;
  const root = document.getElementById('root');
  if (!root || !page || !PAGES.includes(page)) return;
  const html = fragments[`../content/${page}.html`] ?? '';
  const article = h('article', { class: 'prose' });
  // Einzige Stelle mit innerHTML: statische, selbst geschriebene Texte aus dem Build (?raw).
  article.innerHTML = html;
  for (const a of Array.from(article.querySelectorAll<HTMLAnchorElement>('a[href^="#/"]'))) {
    a.setAttribute('href', a.getAttribute('href')!.replace('#/', '') + '.html');
  }
  for (const a of Array.from(article.querySelectorAll<HTMLAnchorElement>('a[href^="http"]'))) {
    a.setAttribute('rel', 'noopener noreferrer');
  }
  const main = h('main', { class: 'wrap page' }, article);
  if (page === 'hilfe') main.append(bookmarkletSection());
  renderChrome(root, page, main);
}

init();
