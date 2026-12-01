import {
  ENTRY_NOT_IN_LIST,
  FIELDS_BY_TYPE,
  FOOTNOTE_TAKES_KEYWORD,
  FOOTNOTE_TAKES_PAGES,
  TYPE_GROUPS,
  TYPE_LABELS,
  formatEntry,
  formatFootnote,
  sortEntries,
  suggestKeyword,
  toCitationType,
  type CitationData,
  type CitationType,
} from '../citation';
import { detectInput, isKbzPageMessage, resolveFromHtml, resolveSource, type SourceData } from '../metadata';
import { bookmarkletSection } from './bookmarklet-ui';
import { renderChrome } from './chrome';
import { copyButton } from './clipboard';
import { confirmDialog } from './dialog';
import { announce, clear, h } from './dom';
import { buildFields, cleanData } from './form';
import { isPersistent, loadList, newId, saveList, sourceKeys, type StoredEntry } from './store';

interface Draft {
  type: CitationType;
  data: Record<string, unknown>;
  warnings: string[];
  confidence: Record<string, 'high' | 'low'>;
  keyword: string;
  keywordTouched: boolean;
  pages: string;
  editingId: string | null;
}

const MAX_INPUT = 2048;

function today() {
  const n = new Date();
  return { year: n.getFullYear(), month: n.getMonth() + 1, day: n.getDate() };
}

/** Eingabe säubern: Steuerzeichen und Leerraum entfernen, Länge begrenzen. */
export function sanitizeInput(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u001f\u007f​-‍﻿]/g, '').trim().slice(0, MAX_INPUT);
}

export function mountApp(root: HTMLElement): void {
  let draft: Draft | null = null;
  let list: StoredEntry[] = loadList();
  let abort: AbortController | null = null;
  let progressTimer = 0;

  // ---------- Grundgerüst ----------
  const input = h('input', {
    type: 'text',
    id: 'q',
    name: 'q',
    inputmode: 'url',
    autocomplete: 'off',
    autocapitalize: 'none',
    spellcheck: 'false',
    placeholder: 'https://…   10.1000/…   978-3-…',
    'aria-describedby': 'q-hint',
  });
  const submit = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Zitat erstellen');
  const manual = h('button', { type: 'button', class: 'btn-text', onclick: () => startManual() }, 'Ohne Link erfassen');
  const status = h('div', { class: 'status', id: 'status', role: 'status', 'aria-live': 'polite' });
  const resultBox = h('section', { class: 'card', id: 'result', 'aria-labelledby': 'result-h', hidden: true });
  const listBox = h('section', { class: 'list-panel', id: 'liste', 'aria-labelledby': 'list-h' });

  const lookup = h(
    'form',
    { class: 'lookup', novalidate: true },
    h('label', { for: 'q', class: 'lookup-label' }, 'Link, DOI oder ISBN einfügen'),
    h('div', { class: 'lookup-row' }, input, submit),
    h(
      'p',
      { class: 'hint', id: 'q-hint' },
      'Zum Abrufen der Angaben werden öffentliche Dienste angefragt, die dabei die Adresse sehen (',
      h('a', { href: 'datenschutz.html' }, 'Datenschutz'),
      '). ',
      manual,
    ),
  );
  lookup.addEventListener('submit', (e) => {
    e.preventDefault();
    void run(input.value);
  });
  input.addEventListener('paste', () => {
    window.setTimeout(() => {
      input.value = sanitizeInput(input.value);
    }, 0);
  });

  const main = h(
    'main',
    { class: 'wrap' },
    h(
      'div',
      { class: 'layout' },
      h(
        'div',
        { class: 'col-main' },
        h('h1', null, 'Quelle zitieren'),
        h('p', { class: 'lead' }, 'Fussnote und Quellenverzeichnis-Eintrag nach den Zitierregeln der Kantonsschule Baden, in Sekunden.'),
        lookup,
        status,
        resultBox,
        h('details', { class: 'more' }, h('summary', null, 'Bookmarklet für schwierige Seiten'), bookmarkletSection('h3')),
      ),
      h('aside', { class: 'col-side', 'aria-label': 'Quellenverzeichnis' }, listBox),
    ),
  );
  renderChrome(root, 'zitieren', main);

  // ---------- Status / Laden ----------
  function clearStatus() {
    window.clearTimeout(progressTimer);
    clear(status);
  }

  function showError(msg: string) {
    clearStatus();
    status.append(
      h(
        'div',
        { class: 'msg msg-error' },
        h('p', null, h('strong', null, 'Das hat nicht geklappt. '), msg),
        h('p', null, 'Prüfen Sie die Eingabe oder erfassen Sie die Quelle ', h('button', { type: 'button', class: 'btn-text', onclick: () => startManual() }, 'ohne Link von Hand'), '.'),
      ),
    );
  }

  function showLoading(text: string) {
    clearStatus();
    const cancel = h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => cancelRun() }, 'Abbrechen');
    const p = h('p', { class: 'loading-text' }, text);
    status.append(h('div', { class: 'msg msg-loading' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), p, cancel));
    progressTimer = window.setTimeout(() => {
      p.textContent = 'Das dauert etwas länger – die kostenlosen Dienste sind manchmal langsam …';
    }, 5000);
  }

  function cancelRun() {
    abort?.abort();
    abort = null;
    submit.disabled = false;
    clearStatus();
    status.append(h('p', { class: 'msg' }, 'Abgebrochen.'));
    announce('Abgebrochen.');
  }

  async function run(raw: string) {
    const q = sanitizeInput(raw);
    input.value = q;
    if (!q) {
      showError('Bitte fügen Sie einen Link, eine DOI oder eine ISBN ein.');
      input.focus();
      return;
    }
    const det = detectInput(q);
    if (!det.ok) {
      showError(det.error);
      input.focus();
      return;
    }
    abort?.abort();
    const ctl = new AbortController();
    abort = ctl;
    submit.disabled = true;
    showLoading('Suche Metadaten …');
    announce('Suche Metadaten …');
    let res;
    try {
      res = await resolveSource(q, { signal: ctl.signal });
    } catch {
      res = { ok: false as const, error: 'Unerwarteter Fehler.' };
    }
    if (abort !== ctl) return; // abgebrochen oder ersetzt
    abort = null;
    submit.disabled = false;
    if (!res.ok) {
      showError(res.error);
      return;
    }
    clearStatus();
    openDraft(res.source);
  }

  // ---------- Entwurf ----------
  function openDraft(src: SourceData) {
    const { type, warnings, confidence, ...rest } = src;
    const t = toCitationType(type);
    const data: Record<string, unknown> = { ...rest };
    draft = {
      type: t,
      data,
      warnings: [...warnings],
      confidence: { ...confidence },
      keyword: suggestKeyword(src.title, src.authors),
      keywordTouched: false,
      pages: '',
      editingId: null,
    };
    renderResult(true);
  }

  function startManual() {
    abort?.abort();
    abort = null;
    submit.disabled = false;
    clearStatus();
    draft = {
      type: 'buch',
      data: { authors: [{ family: '' }], accessed: today() },
      warnings: [],
      confidence: {},
      keyword: '',
      keywordTouched: false,
      pages: '',
      editingId: null,
    };
    renderResult(true);
  }

  function figureNumber(): number {
    if (!draft) return 1;
    const bilder = list.filter((e) => e.type === 'bild');
    if (draft.editingId) {
      const idx = bilder.findIndex((e) => e.id === draft!.editingId);
      if (idx >= 0) return idx + 1;
    }
    return bilder.length + 1;
  }

  // ---------- Ergebnis-Karte ----------
  let entryEl: HTMLElement;
  let footEl: HTMLElement;
  let warnEl: HTMLElement;
  let addBtn: HTMLButtonElement;
  let keywordInput: HTMLInputElement | null = null;
  let lastEntryText = '';
  let lastFootText = '';

  function renderResult(focus: boolean) {
    if (!draft) {
      resultBox.hidden = true;
      return;
    }
    const d = draft;
    clear(resultBox);
    resultBox.hidden = false;

    // Typ-Auswahl
    const sel = h('select', { id: 'type-select' });
    for (const g of TYPE_GROUPS) {
      const og = h('optgroup', { label: g.label });
      for (const t of g.types) og.append(h('option', { value: t, selected: t === d.type }, TYPE_LABELS[t]));
      sel.append(og);
    }
    sel.addEventListener('change', () => {
      d.type = sel.value as CitationType;
      renderResult(false);
      document.getElementById('type-select')?.focus();
      announce('Quellentyp geändert: ' + TYPE_LABELS[d.type]);
    });

    warnEl = h('div', { class: 'warnings' });
    entryEl = h('p', { class: 'cite', id: 'cite-entry', lang: 'de-CH' });
    footEl = h('p', { class: 'cite', id: 'cite-foot', lang: 'de-CH' });

    const takesKeyword = FOOTNOTE_TAKES_KEYWORD.has(d.type);
    const takesPages = FOOTNOTE_TAKES_PAGES.has(d.type);
    keywordInput = null;
    const extras = h('div', { class: 'foot-extras' });
    if (takesKeyword) {
      keywordInput = h('input', { type: 'text', id: 'kw', autocomplete: 'off', value: d.keyword });
      keywordInput.addEventListener('input', () => {
        d.keyword = keywordInput!.value;
        d.keywordTouched = true;
        refresh();
      });
      extras.append(
        h('div', { class: 'field' }, h('label', { for: 'kw' }, 'Stichwort'), keywordInput, h('p', { class: 'hint' }, 'Prägnantes Wort aus dem Titel.')),
      );
    }
    if (takesPages) {
      const pg = h('input', { type: 'text', id: 'pg', autocomplete: 'off', value: d.pages, placeholder: 'z. B. 24 oder 24–26' });
      pg.addEventListener('input', () => {
        d.pages = pg.value;
        refresh();
      });
      extras.append(h('div', { class: 'field' }, h('label', { for: 'pg' }, 'Seite(n)'), pg));
    }

    const notInList = ENTRY_NOT_IN_LIST.has(d.type);
    addBtn = h('button', { type: 'button', class: 'btn btn-primary', onclick: () => void addToList() }, d.editingId ? 'Änderung speichern' : 'Zum Quellenverzeichnis hinzufügen');
    if (notInList) addBtn.disabled = true;

    const entryBlock = notInList
      ? h('div', { class: 'cite-block' }, h('h3', null, 'Eintrag im Quellenverzeichnis'), h('p', { class: 'muted' }, 'Dieser Quellentyp erscheint nur in der Fussnote, nicht im Quellenverzeichnis.'))
      : h(
          'div',
          { class: 'cite-block' },
          h('h3', null, 'Eintrag im Quellenverzeichnis'),
          entryEl,
          h('div', { class: 'actions' }, copyButton('Eintrag kopieren', () => lastEntryText, { selectTarget: () => entryEl })),
        );

    const ctx = {
      data: d.data,
      confidence: d.confidence,
      onChange: (key: string) => {
        if (key === 'title' && !d.keywordTouched) {
          d.keyword = suggestKeyword(String(d.data.title ?? ''), d.data.authors as any);
          if (keywordInput) keywordInput.value = d.keyword;
        }
        refresh();
      },
    };
    const fields = buildFields(FIELDS_BY_TYPE[d.type], ctx);

    resultBox.append(
      h('h2', { id: 'result-h', tabindex: '-1' }, d.editingId ? 'Eintrag bearbeiten' : 'Zitat prüfen'),
      h('div', { class: 'field' }, h('label', { for: 'type-select' }, 'Quellentyp'), sel),
      warnEl,
      h(
        'div',
        { class: 'preview' },
        entryBlock,
        h(
          'div',
          { class: 'cite-block' },
          h('h3', null, 'Fussnote (Kurzbeleg)'),
          extras,
          footEl,
          h('div', { class: 'actions' }, copyButton('Fussnote kopieren', () => lastFootText, { selectTarget: () => footEl })),
        ),
        h('div', { class: 'actions actions-main' }, addBtn, h('button', { type: 'button', class: 'btn-text', onclick: () => discard() }, 'Verwerfen')),
      ),
      h('h3', { class: 'form-h' }, 'Angaben prüfen und korrigieren'),
      h('p', { class: 'hint' }, 'Mit * markierte Felder sind Pflicht. Hellgrau hinterlegte Felder wurden unsicher erkannt.'),
      fields,
    );
    refresh();
    if (focus) {
      document.getElementById('result-h')?.focus();
      resultBox.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
      announce('Ergebnis bereit. Bitte Angaben prüfen.');
    }
  }

  function reducedMotion(): boolean {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  function compute(data: CitationData, type: CitationType, keyword: string, pages: string, fig: number) {
    const entry = formatEntry(data, type, { figureNumber: fig });
    const foot = formatFootnote(data, type, { keyword: keyword.trim() || undefined, pages: pages.trim() || undefined, figureNumber: fig });
    return { entry, foot };
  }

  let rafId = 0;
  function refresh() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      updatePreview();
    });
  }

  function updatePreview() {
    if (!draft) return;
    const d = draft;
    const data = cleanData(d.data);
    const { entry, foot } = compute(data, d.type, d.keyword, d.pages, figureNumber());
    lastEntryText = entry.text;
    lastFootText = foot.text;
    entryEl.textContent = entry.text;
    footEl.textContent = foot.text;
    const all: string[] = [];
    for (const w of [...d.warnings, ...entry.warnings, ...foot.warnings]) if (!all.includes(w)) all.push(w);
    clear(warnEl);
    if (all.length) {
      warnEl.append(h('p', { class: 'warn-h' }, 'Bitte beachten:'), h('ul', null, ...all.map((w) => h('li', null, w))));
      warnEl.classList.add('has');
    } else warnEl.classList.remove('has');
  }

  function discard() {
    draft = null;
    renderResult(false);
    input.focus();
  }

  // ---------- Quellenverzeichnis ----------
  async function addToList() {
    if (!draft) return;
    const d = draft;
    const data = cleanData(d.data);
    const keys = sourceKeys(data);
    const dup = keys.length ? list.find((e) => e.id !== d.editingId && sourceKeys(e.data).some((k) => keys.includes(k))) : undefined;
    let replaceId = d.editingId;
    if (dup) {
      const ok = await confirmDialog('Diese Quelle ist bereits im Quellenverzeichnis. Den bestehenden Eintrag ersetzen?', 'Ersetzen', 'Abbrechen');
      if (!ok) return;
      if (replaceId) list = list.filter((e) => e.id !== dup.id);
      else replaceId = dup.id;
    }
    const entry: StoredEntry = {
      id: replaceId ?? newId(),
      type: d.type,
      data,
      keyword: d.keyword.trim() || undefined,
      pages: d.pages.trim() || undefined,
      added: Date.now(),
    };
    const idx = list.findIndex((e) => e.id === entry.id);
    if (idx >= 0) list[idx] = { ...entry, added: list[idx]!.added };
    else list.push(entry);
    saveList(list);
    draft = null;
    renderResult(false);
    input.value = '';
    renderList();
    announce('Zum Quellenverzeichnis hinzugefügt.');
    input.focus();
  }

  function listText(): { e: StoredEntry; text: string }[] {
    const bilder = list.filter((e) => e.type === 'bild');
    const rows = list
      .filter((e) => !ENTRY_NOT_IN_LIST.has(e.type))
      .map((e) => {
        try {
          return { e, text: formatEntry(e.data, e.type, { figureNumber: Math.max(1, bilder.indexOf(e) + 1) }).text };
        } catch {
          return { e, text: '(Eintrag nicht lesbar – bitte bearbeiten oder löschen)' };
        }
      });
    return sortEntries(rows, (r) => r.text);
  }

  function renderList() {
    clear(listBox);
    const rows = listText();
    const ol = h('ol', { class: 'entries' });
    for (const { e, text } of rows) {
      const short = (typeof e.data.title === 'string' ? e.data.title : text).slice(0, 40);
      const p = h('p', { class: 'cite' }, text);
      ol.append(
        h(
          'li',
          null,
          p,
          h(
            'div',
            { class: 'entry-actions' },
            copyButton('Kopieren', () => text, { className: 'btn-text', ariaLabel: `Eintrag kopieren: ${short}`, selectTarget: () => p }),
            h('button', { type: 'button', class: 'btn-text', 'aria-label': `Eintrag bearbeiten: ${short}`, onclick: () => edit(e) }, 'Bearbeiten'),
            h('button', { type: 'button', class: 'btn-text danger', 'aria-label': `Eintrag löschen: ${short}`, onclick: () => remove(e) }, 'Löschen'),
          ),
        ),
      );
    }
    listBox.append(h('h2', { id: 'list-h' }, 'Quellenverzeichnis ', h('span', { class: 'count' }, `(${rows.length})`)));
    if (rows.length === 0) {
      listBox.append(h('p', { class: 'muted' }, 'Noch leer. Erstellen Sie ein Zitat und fügen Sie es hinzu – die Einträge werden automatisch alphabetisch sortiert.'));
    } else {
      listBox.append(
        ol,
        h(
          'div',
          { class: 'actions list-actions' },
          copyButton('Alles kopieren', () => rows.map((r) => r.text).join('\n')),
          h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => download(rows.map((r) => r.text)) }, 'Als .txt herunterladen'),
          h('button', { type: 'button', class: 'btn-text danger', onclick: () => void clearAll() }, 'Alle löschen'),
        ),
      );
    }
    listBox.append(
      h(
        'p',
        { class: 'hint' },
        isPersistent()
          ? 'Gespeichert nur in diesem Browser auf diesem Gerät. Es wird nichts hochgeladen.'
          : 'Der Browser erlaubt kein Speichern: Die Liste geht beim Schliessen der Seite verloren. Bitte vorher kopieren oder herunterladen.',
      ),
    );
  }

  function edit(e: StoredEntry) {
    const data: Record<string, unknown> = JSON.parse(JSON.stringify(e.data));
    draft = {
      type: e.type,
      data,
      warnings: [],
      confidence: {},
      keyword: e.keyword ?? suggestKeyword(String(data.title ?? ''), data.authors as any),
      keywordTouched: !!e.keyword,
      pages: e.pages ?? '',
      editingId: e.id,
    };
    renderResult(true);
  }

  async function remove(e: StoredEntry) {
    if (!(await confirmDialog('Diesen Eintrag löschen?', 'Löschen'))) return;
    list = list.filter((x) => x.id !== e.id);
    saveList(list);
    if (draft?.editingId === e.id) discard();
    renderList();
    announce('Eintrag gelöscht.');
  }

  async function clearAll() {
    if (!(await confirmDialog(`Alle ${list.length} Einträge aus dem Quellenverzeichnis löschen? Das kann nicht rückgängig gemacht werden.`, 'Alle löschen'))) return;
    list = [];
    saveList(list);
    renderList();
    announce('Alle Einträge gelöscht.');
  }

  function download(lines: string[]) {
    try {
      const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: 'quellenverzeichnis.txt' });
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      announce('Herunterladen nicht möglich. Bitte «Alles kopieren» verwenden.');
    }
  }

  // ---------- Bookmarklet-Empfang ----------
  function listenForBookmarklet() {
    showLoading('Warte auf die Seite vom Bookmarklet …');
    let handled = false;
    const onMsg = (ev: MessageEvent) => {
      if (handled || !isKbzPageMessage(ev.data)) return;
      handled = true;
      try {
        (ev.source as Window | null)?.postMessage({ type: 'kbz-ack' }, ev.origin);
      } catch {
        /* ignorieren */
      }
      window.removeEventListener('message', onMsg);
      const res = resolveFromHtml(ev.data.html, ev.data.url);
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch {
        /* ignorieren */
      }
      if (!res.ok) return showError(res.error);
      clearStatus();
      input.value = sanitizeInput(ev.data.url);
      openDraft(res.source);
    };
    window.addEventListener('message', onMsg);
  }

  // ---------- Start ----------
  renderList();
  if (location.hash === '#bm') {
    listenForBookmarklet();
  } else {
    let q: string | null = null;
    try {
      q = new URLSearchParams(location.search).get('q');
    } catch {
      /* ignorieren */
    }
    if (q) {
      const clean = sanitizeInput(q);
      input.value = clean;
      if (clean) void run(clean);
    }
  }
}
