import { buildBookmarklet } from '../metadata';
import { h } from './dom';

/** Abschnitt mit ziehbarem Bookmarklet und Erklärung. */
export function bookmarkletSection(headingTag: 'h2' | 'h3' = 'h2'): HTMLElement {
  const appUrl = new URL('./', location.href);
  appUrl.hash = '';
  appUrl.search = '';
  let link: HTMLElement;
  let note: string | null = null;
  try {
    if (appUrl.origin === 'null' || !/^https?:$/.test(appUrl.protocol)) throw new Error('origin');
    const href = buildBookmarklet(appUrl.href);
    link = h('a', { class: 'bookmarklet', draggable: 'true', href: 'about:blank' }, 'Zitierhilfe-Bookmarklet');
    link.setAttribute('href', href);
    link.addEventListener('click', (e) => {
      e.preventDefault();
      status.textContent = 'Nicht hier anklicken: Ziehen Sie den Link in die Lesezeichenleiste und klicken Sie ihn dann auf der Seite an, die Sie zitieren möchten.';
    });
  } catch {
    link = h('span', { class: 'muted' }, 'Das Bookmarklet ist nur auf der veröffentlichten Seite (https) verfügbar.');
    note = null;
  }
  const status = h('p', { class: 'hint', role: 'status' });
  return h(
    'section',
    { class: 'bookmarklet-box', id: 'bookmarklet', 'aria-labelledby': 'bm-h' },
    h(headingTag, { id: 'bm-h' }, 'Bookmarklet für schwierige Seiten'),
    h(
      'p',
      null,
      'Wenn ein Link nicht automatisch gelesen werden kann (Login, Bezahlschranke, überlastete Dienste), liest das Bookmarklet die gerade geöffnete Seite direkt in Ihrem Browser und übergibt sie an diese App. Die Seite wird dabei an keinen Server geschickt.',
    ),
    h(
      'ol',
      null,
      h('li', null, 'Ziehen Sie diesen Link in Ihre Lesezeichenleiste: ', link),
      h('li', null, 'Öffnen Sie die Seite, die Sie zitieren möchten.'),
      h('li', null, 'Klicken Sie auf das Lesezeichen. Die Zitierhilfe öffnet sich in einem neuen Tab und zeigt das Ergebnis.'),
    ),
    note ? h('p', { class: 'hint' }, note) : null,
    status,
  );
}
