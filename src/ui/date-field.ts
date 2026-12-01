/**
 * Datumsfeld: ein Textfeld mit nachsichtigem Parser, Anzeige des Verstandenen, Kalender-Auswahl,
 * "Heute"-Knopf und "Datum unbekannt (o.J.)". Teildaten (nur Jahr / Monat und Jahr) sind erlaubt.
 */
import type { DateParts } from '../types';
import { h, nextId } from './dom';
import { formatParts, parseDateInput } from './date-parse';

export interface DateFieldOptions {
  /** id des Textfelds (für das <label>). */
  id: string;
  /** ids der Hinweis-Absätze für aria-describedby. */
  describedBy: string;
  value: DateParts | undefined;
  placeholder: string;
  /** "Datum unbekannt (o.J.)" anbieten. */
  allowUnknown: boolean;
  unknown: boolean;
  /** "Heute"-Knopf anbieten. */
  today: boolean;
  /** Nur vollständige Daten (TT.MM.JJJJ) zulassen, z. B. beim Abrufdatum. */
  requireFull: boolean;
  /** Bei Datumsfeldern, die nur ein Jahr brauchen, zeigt die Meldung "nur Jahr". */
  onChange: (parts: DateParts | undefined, unknown: boolean) => void;
  now?: () => Date;
}

const SVG = 'http://www.w3.org/2000/svg';

function calendarIcon(): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '22');
  svg.setAttribute('height', '22');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5');
  p.setAttribute('fill', 'none');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '2');
  p.setAttribute('stroke-linecap', 'square');
  svg.appendChild(p);
  return svg;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function dateField(o: DateFieldOptions): HTMLElement {
  const now = o.now ?? (() => new Date());
  const msgId = nextId('dm');
  let unknown = o.allowUnknown && o.unknown;
  let showErr = false;
  let timer = 0;

  const input = h('input', {
    type: 'text',
    id: o.id,
    class: 'date-input',
    inputmode: 'numeric',
    autocomplete: 'off',
    autocapitalize: 'none',
    spellcheck: 'false',
    enterkeyhint: 'next',
    placeholder: o.placeholder,
    'aria-describedby': `${o.describedBy} ${msgId}`.trim(),
    'aria-invalid': 'false',
  });
  input.value = o.value?.year ? formatParts(o.value) : '';

  const msg = h('p', { class: 'date-msg', id: msgId, role: 'status', 'aria-live': 'polite' });

  const native = h('input', {
    type: 'date',
    class: 'date-native',
    tabindex: '-1',
    'aria-label': 'Datum im Kalender wählen',
    min: '1900-01-01',
  });
  const syncNativeBounds = () => {
    const n = now();
    native.max = `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
  };
  syncNativeBounds();

  const calBtn = h('button', { type: 'button', class: 'date-btn', 'aria-label': 'Kalender öffnen' }, calendarIcon());
  const todayBtn = o.today ? h('button', { type: 'button', class: 'btn btn-secondary date-today' }, 'Heute') : null;

  let unknownBox: HTMLInputElement | null = null;

  const show = (text: string, kind: '' | 'ok' | 'err') => {
    msg.textContent = text;
    msg.className = 'date-msg' + (kind ? ' is-' + kind : '');
  };

  /** Liest das Textfeld, meldet das Ergebnis nach aussen und aktualisiert die Anzeige. */
  const commit = () => {
    window.clearTimeout(timer);
    if (unknown) {
      input.setAttribute('aria-invalid', 'false');
      show('→ o.J. (ohne Jahr)', 'ok');
      o.onChange(undefined, true);
      return;
    }
    const r = parseDateInput(input.value, now());
    if (r.status === 'empty') {
      input.setAttribute('aria-invalid', 'false');
      show('', '');
      native.value = '';
      o.onChange(undefined, false);
      return;
    }
    if (r.status === 'ok') {
      if (o.requireFull && r.precision !== 'day') {
        input.setAttribute('aria-invalid', String(showErr));
        show(showErr ? 'Hier braucht es ein vollständiges Datum mit Tag, Monat und Jahr, z. B. 12.03.2024.' : '', showErr ? 'err' : '');
        o.onChange(undefined, false);
        return;
      }
      input.setAttribute('aria-invalid', 'false');
      show(r.precision === 'year' ? `→ nur Jahr: ${r.normalized}` : r.precision === 'month' ? `→ ${r.normalized} (nur Monat und Jahr)` : `→ ${r.normalized}`, 'ok');
      native.value = r.precision === 'day' ? `${r.parts.year}-${pad(r.parts.month!)}-${pad(r.parts.day!)}` : '';
      o.onChange(r.parts, false);
      return;
    }
    input.setAttribute('aria-invalid', String(showErr));
    show(showErr ? r.message : '', showErr ? 'err' : '');
    o.onChange(undefined, false);
  };

  input.addEventListener('input', () => {
    window.clearTimeout(timer);
    // Während des Tippens nur still prüfen; Fehler erst nach dem Verlassen des Felds (oder wenn schon einer sichtbar ist).
    timer = window.setTimeout(commit, 400);
    const r = parseDateInput(input.value, now());
    o.onChange(r.status === 'ok' && (!o.requireFull || r.precision === 'day') ? r.parts : undefined, false);
    if (showErr) commit();
  });
  input.addEventListener('blur', () => {
    showErr = true;
    commit();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      showErr = true;
      commit();
    }
  });

  const setText = (text: string) => {
    input.value = text;
    showErr = true;
    commit();
  };

  calBtn.addEventListener('click', () => {
    syncNativeBounds();
    try {
      if (typeof native.showPicker === 'function') native.showPicker();
      else {
        native.focus();
        native.click();
      }
    } catch {
      native.focus();
      native.click();
    }
  });
  native.addEventListener('change', () => {
    const m = native.value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return;
    setText(`${m[3]}.${m[2]}.${m[1]}`);
    input.focus();
  });

  todayBtn?.addEventListener('click', () => {
    const n = now();
    setText(`${pad(n.getDate())}.${pad(n.getMonth() + 1)}.${n.getFullYear()}`);
    input.focus();
  });

  const setUnknown = (v: boolean) => {
    unknown = v;
    input.disabled = v;
    calBtn.disabled = v;
    if (todayBtn) todayBtn.disabled = v;
    if (v) {
      input.value = '';
      showErr = false;
    }
    commit();
  };

  if (o.allowUnknown) {
    const id = nextId('du');
    unknownBox = h('input', { type: 'checkbox', id, checked: unknown });
    unknownBox.addEventListener('change', () => {
      setUnknown(unknownBox!.checked);
      if (!unknownBox!.checked) input.focus();
    });
  }

  const row = h('div', { class: 'date-row' }, input, h('div', { class: 'date-cal' }, calBtn, native), todayBtn);
  const root = h(
    'div',
    { class: 'date-field' },
    row,
    msg,
    unknownBox ? h('div', { class: 'date-unknown' }, unknownBox, h('label', { for: unknownBox.id }, 'Datum unbekannt (o.J.)')) : null,
  );

  // Anfangszustand anzeigen (Fehler erst nach Interaktion)
  if (unknown) setUnknown(true);
  else if (input.value) {
    const r = parseDateInput(input.value, now());
    if (r.status === 'ok') {
      show(r.precision === 'year' ? `→ nur Jahr: ${r.normalized}` : r.precision === 'month' ? `→ ${r.normalized} (nur Monat und Jahr)` : `→ ${r.normalized}`, 'ok');
      if (r.precision === 'day') native.value = `${r.parts.year}-${pad(r.parts.month!)}-${pad(r.parts.day!)}`;
    }
  }
  return root;
}
