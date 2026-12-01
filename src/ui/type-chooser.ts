import { TYPE_GROUPS, TYPE_LABELS, type CitationType } from '../citation';
import { announce, clear, h, nextId } from './dom';
import { COMMON_TYPES, TYPE_EXAMPLES, searchTypes } from './type-data';

export interface ChooserOptions {
  current?: CitationType;
  onPick: (t: CitationType) => void;
  onCancel: () => void;
  cancelLabel: string;
}

export interface Chooser {
  el: HTMLElement;
  /** Fokus setzen: auf Geräten mit Maus ins Suchfeld, sonst auf die Überschrift (keine Tastatur einblenden). */
  focus(): void;
}

export function typeChooser(opts: ChooserOptions): Chooser {
  const uid = nextId('tc');
  const results = h('div', { class: 'chooser-results' });
  const live = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const heading = h('h2', { id: uid + '-h', tabindex: '-1', class: 'chooser-h' }, 'Was möchtest du zitieren?');
  const search = h('input', {
    type: 'search',
    id: uid + '-q',
    class: 'chooser-q',
    autocomplete: 'off',
    autocapitalize: 'none',
    spellcheck: 'false',
    enterkeyhint: 'search',
    placeholder: 'z. B. Zeitung, YouTube, ChatGPT, Foto …',
  });

  const card = (t: CitationType): HTMLElement => {
    const btn = h(
      'button',
      {
        type: 'button',
        class: 'type-card' + (opts.current === t ? ' is-current' : ''),
        'data-type': t,
        'aria-current': opts.current === t ? 'true' : undefined,
        onclick: () => opts.onPick(t),
      },
      h('span', { class: 'type-name' }, TYPE_LABELS[t]),
      h('span', { class: 'type-ex' }, TYPE_EXAMPLES[t]),
    );
    return h('li', null, btn);
  };

  const section = (title: string, types: CitationType[], note?: string): HTMLElement => {
    const hid = nextId('tg');
    return h(
      'section',
      { class: 'type-group', 'aria-labelledby': hid },
      h('h3', { id: hid }, title),
      note ? h('p', { class: 'hint' }, note) : null,
      h('ul', { class: 'type-grid' }, ...types.map(card)),
    );
  };

  let matches: CitationType[] = [];

  const render = () => {
    clear(results);
    const q = search.value.trim();
    if (!q) {
      matches = [];
      results.append(section('Häufig verwendet', COMMON_TYPES));
      const common = new Set(COMMON_TYPES);
      for (const g of TYPE_GROUPS) {
        const rest = g.types.filter((t) => !common.has(t));
        if (rest.length) results.append(section(g.label.replace(' (per Link)', ''), rest));
      }
      live.textContent = '';
      return;
    }
    const found = searchTypes(q);
    matches = found.map((m) => m.type);
    if (!found.length) {
      results.append(
        h(
          'div',
          { class: 'chooser-empty' },
          h('p', null, h('strong', null, `Nichts gefunden für «${q}».`), ' Versuch es mit einem anderen Wort, z. B. «Zeitung», «Buch» oder «Video».'),
          h(
            'button',
            {
              type: 'button',
              class: 'btn-text',
              onclick: () => {
                search.value = '';
                render();
                search.focus();
              },
            },
            'Alle Quellentypen anzeigen',
          ),
        ),
      );
      live.textContent = 'Keine Treffer.';
      return;
    }
    results.append(h('ul', { class: 'type-grid', 'aria-label': 'Treffer' }, ...matches.map(card)));
    live.textContent = found.length === 1 ? '1 Treffer.' : `${found.length} Treffer.`;
  };

  search.addEventListener('input', render);

  const cards = (): HTMLButtonElement[] => Array.from(results.querySelectorAll<HTMLButtonElement>('.type-card'));
  const move = (from: HTMLElement, key: string) => {
    const all = cards();
    const i = all.indexOf(from as HTMLButtonElement);
    if (i < 0) return;
    if (key === 'ArrowRight') return all[Math.min(i + 1, all.length - 1)]?.focus();
    if (key === 'ArrowLeft') {
      if (i === 0) return search.focus();
      return all[i - 1]?.focus();
    }
    const dir = key === 'ArrowDown' ? 1 : -1;
    const r = from.getBoundingClientRect();
    let best: HTMLButtonElement | undefined;
    let bestScore = Infinity;
    for (const c of all) {
      const b = c.getBoundingClientRect();
      const dy = (b.top - r.top) * dir;
      if (dy < 4) continue;
      const score = dy * 1000 + Math.abs(b.left - r.left);
      if (score < bestScore) {
        best = c;
        bestScore = score;
      }
    }
    if (best) best.focus();
    else if (dir < 0) search.focus();
  };

  const root = h(
    'div',
    { class: 'chooser' },
    heading,
    h('label', { for: uid + '-q', class: 'sr-only' }, 'Quellentyp suchen'),
    h('div', { class: 'chooser-bar' }, search, h('button', { type: 'button', class: 'btn-text', onclick: () => opts.onCancel() }, opts.cancelLabel)),
    live,
    results,
  );

  root.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (t === search && search.value) {
        search.value = '';
        render();
      } else opts.onCancel();
      return;
    }
    if (t === search) {
      if (e.key === 'Enter') {
        e.preventDefault();
        const first = matches[0];
        if (first) opts.onPick(first);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        cards()[0]?.focus();
      }
      return;
    }
    if (t.classList.contains('type-card') && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      move(t, e.key);
    }
  });

  render();
  announce('Quellentyp wählen.');
  return {
    el: root,
    focus() {
      const fine = window.matchMedia?.('(pointer: fine)').matches ?? true;
      if (fine) search.focus();
      else heading.focus();
    },
  };
}
