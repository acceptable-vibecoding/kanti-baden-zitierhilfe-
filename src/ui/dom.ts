/** Minimaler DOM-Helfer. Strings werden immer als Text eingefügt (nie als HTML). */
export type Child = Node | string | null | undefined | false;
type AttrValue = string | number | boolean | null | undefined | ((e: Event) => void);

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, AttrValue> | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (typeof v === 'function') {
        el.addEventListener(k.replace(/^on/, '').toLowerCase(), v);
      } else if (k === 'class') {
        el.className = String(v);
      } else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden') {
        (el as unknown as Record<string, unknown>)[k] = v;
      } else {
        el.setAttribute(k, v === true ? '' : String(v));
      }
    }
  }
  append(el, ...children);
  return el;
}

export function append(el: Node, ...children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
}

export function clear(el: Node): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

let uid = 0;
export const nextId = (prefix = 'f'): string => `${prefix}${++uid}`;

let liveEl: HTMLElement | null = null;
/** Meldung für Screenreader (aria-live). */
export function announce(msg: string): void {
  if (!liveEl) {
    liveEl = h('div', { class: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    document.body.appendChild(liveEl);
  }
  liveEl.textContent = '';
  const el = liveEl;
  window.setTimeout(() => {
    el.textContent = msg;
  }, 30);
}

export function safeStorage(): Storage | null {
  try {
    const s = window.localStorage;
    const k = '__kbz_test__';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return null;
  }
}
