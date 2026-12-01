import {
  ENTRY_NOT_IN_LIST,
  FIELDS_BY_TYPE,
  FOOTNOTE_TAKES_KEYWORD,
  FOOTNOTE_TAKES_PAGES,
  TYPE_LABELS,
  formatEntry,
  sortEntries,
  suggestKeyword,
  toCitationType,
  type CitationType,
  type FieldSpec,
} from '../citation';
import { detectInput, isKbzPageMessage, resolveFromHtml, resolveSource, type SourceData } from '../metadata';
import { bookmarkletSection } from './bookmarklet-ui';
import { renderChrome } from './chrome';
import { copyButton } from './clipboard';
import { confirmDialog } from './dialog';
import { announce, append, clear, h } from './dom';
import { buildPreview, splitPlaceholders } from './completeness';
import { clearDraft, hasUserContent, loadDraft, saveDraft } from './draft';
import { shortLabel } from './field-help';
import { buildForm, type BuiltForm, type FormCtx } from './form';
import { cleanData } from './form-data';
import { typeChooser } from './type-chooser';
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
  /** Datumsfelder mit "Datum unbekannt (o.J.)". */
  unknown: Set<string>;
  origin: 'link' | 'manual' | 'edit';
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
  const restoreBox = h('section', { class: 'msg restore', 'aria-label': 'Entwurf', hidden: true });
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
        restoreBox,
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
        h('p', null, 'Prüfe die Eingabe oder erfasse die Quelle ', h('button', { type: 'button', class: 'btn-text', onclick: () => startManual() }, 'ohne Link von Hand'), '.'),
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
      showError('Bitte füge einen Link, eine DOI oder eine ISBN ein.');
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
      unknown: new Set(),
      origin: 'link',
    };
    chooserOpen = false;
    restoreBox.hidden = true;
    renderResult('heading');
  }

  function startManual() {
    abort?.abort();
    abort = null;
    submit.disabled = false;
    clearStatus();
    restoreBox.hidden = true;
    draft = {
      type: 'buch',
      data: { authors: [{ family: '' }], accessed: today() },
      warnings: [],
      confidence: {},
      keyword: '',
      keywordTouched: false,
      pages: '',
      editingId: null,
      unknown: new Set(),
      origin: 'manual',
    };
    chooserOpen = true;
    chooserFromForm = false;
    renderResult('heading');
  }

  /** Typ gewählt (oder geändert): gemeinsame Werte bleiben, Abrufdatum wird bei Bedarf ergänzt. */
  function pickType(t: CitationType) {
    if (!draft) return;
    draft.type = t;
    if (!draft.data.accessed) draft.data.accessed = today();
    chooserOpen = false;
    isbnNote = '';
    renderResult('heading');
    scheduleSave();
    announce('Quellentyp: ' + TYPE_LABELS[t]);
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

  // ---------- Entwurf zwischenspeichern ----------
  let saveTimer = 0;
  function scheduleSave() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveNow, 400);
  }
  function saveNow() {
    window.clearTimeout(saveTimer);
    if (!draft || draft.editingId || chooserOpen) return;
    saveDraft({
      type: draft.type,
      data: draft.data,
      keyword: draft.keyword,
      keywordTouched: draft.keywordTouched,
      pages: draft.pages,
      unknown: [...draft.unknown],
    });
  }
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveNow();
  });

  // ---------- Ergebnis-Karte ----------
  let entryEl: HTMLElement;
  let footEl: HTMLElement;
  let peekEl: HTMLElement;
  let progressEl: HTMLElement;
  let progressBar: HTMLProgressElement;
  let chipsEl: HTMLElement;
  let warnEl: HTMLElement;
  let addBtn: HTMLButtonElement;
  let keywordInput: HTMLInputElement | null = null;
  let form: BuiltForm | null = null;
  let lastEntryText = '';
  let lastFootText = '';
  let lastMissing: FieldSpec[] = [];
  let chooserOpen = false;
  let chooserFromForm = false;
  let previewOpen = false;
  let isbnNote = '';

  const BOOK_TYPES: ReadonlySet<CitationType> = new Set<CitationType>(['buch', 'ebook', 'sammelband']);

  function renderResult(focus: 'heading' | 'none') {
    if (!draft) {
      resultBox.hidden = true;
      document.body.classList.remove('has-draft');
      return;
    }
    const d = draft;
    clear(resultBox);
    resultBox.hidden = false;
    document.body.classList.add('has-draft');

    if (chooserOpen) {
      const ch = typeChooser({
        current: chooserFromForm ? d.type : undefined,
        onPick: pickType,
        cancelLabel: chooserFromForm ? 'Zurück zum Formular' : 'Abbrechen',
        onCancel: () => {
          if (chooserFromForm) {
            chooserOpen = false;
            renderResult('heading');
          } else discard(true);
        },
      });
      resultBox.append(ch.el);
      ch.focus();
      resultBox.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
      return;
    }

    const specs = FIELDS_BY_TYPE[d.type];
    warnEl = h('div', { class: 'warnings' });
    entryEl = h('p', { class: 'cite', id: 'cite-entry', lang: 'de-CH' });
    footEl = h('p', { class: 'cite', id: 'cite-foot', lang: 'de-CH' });
    peekEl = h('p', { class: 'preview-peek', 'aria-hidden': 'true' });
    progressEl = h('p', { class: 'progress-text', role: 'status', 'aria-live': 'polite' });
    progressBar = h('progress', { class: 'progress-bar', 'aria-hidden': 'true', max: 1, value: 0 });
    chipsEl = h('p', { class: 'progress-chips' });

    const takesKeyword = FOOTNOTE_TAKES_KEYWORD.has(d.type);
    const takesPages = FOOTNOTE_TAKES_PAGES.has(d.type);
    keywordInput = null;
    const extras = h('div', { class: 'foot-extras' });
    if (takesKeyword) {
      keywordInput = h('input', {
        type: 'text',
        id: 'kw',
        autocomplete: 'off',
        autocapitalize: 'sentences',
        spellcheck: 'false',
        enterkeyhint: 'next',
        'aria-describedby': 'kw-hint',
        value: d.keyword,
        placeholder: 'z. B. Indien',
      });
      keywordInput.addEventListener('input', () => {
        d.keyword = keywordInput!.value;
        d.keywordTouched = true;
        refresh();
        scheduleSave();
      });
      extras.append(
        h('div', { class: 'field' }, h('label', { for: 'kw' }, 'Stichwort'), h('p', { class: 'hint', id: 'kw-hint' }, 'Ein prägnantes Wort aus dem Titel. Wird automatisch vorgeschlagen.'), keywordInput),
      );
    }
    if (takesPages) {
      const pg = h('input', {
        type: 'text',
        id: 'pg',
        autocomplete: 'off',
        autocapitalize: 'none',
        enterkeyhint: 'next',
        'aria-describedby': 'pg-hint',
        value: d.pages,
        placeholder: 'z. B. 24 oder 24-26',
      });
      pg.addEventListener('input', () => {
        d.pages = pg.value;
        refresh();
        scheduleSave();
      });
      extras.append(h('div', { class: 'field' }, h('label', { for: 'pg' }, 'Seite(n) für die Fussnote'), h('p', { class: 'hint', id: 'pg-hint' }, 'Die Seite, auf der du die Stelle gefunden hast.'), pg));
    }

    const notInList = ENTRY_NOT_IN_LIST.has(d.type);
    addBtn = h(
      'button',
      { type: 'button', class: 'btn btn-primary', onclick: () => void addToList() },
      d.editingId ? 'Änderung speichern' : 'Zum Quellenverzeichnis hinzufügen',
    );
    if (notInList) addBtn.disabled = true;

    const confirmIncomplete = (what: string) => async () => {
      if (!lastMissing.length) return true;
      return confirmDialog(
        `Es fehlen noch Pflichtangaben (${lastMissing.map((s) => shortLabel(s.label)).join(', ')}). In der Kopie stehen dann Platzhalter wie «[Titel]». ${what}`,
        'Trotzdem kopieren',
        'Zurück zum Formular',
      );
    };

    const entryBlock = notInList
      ? h('div', { class: 'cite-block' }, h('h3', null, 'Eintrag im Quellenverzeichnis'), h('p', { class: 'muted' }, 'Dieser Quellentyp erscheint nur in der Fussnote, nicht im Quellenverzeichnis.'))
      : h(
          'div',
          { class: 'cite-block' },
          h('h3', null, 'Eintrag im Quellenverzeichnis'),
          entryEl,
          h('div', { class: 'actions' }, copyButton('Eintrag kopieren', () => lastEntryText, { selectTarget: () => entryEl, confirm: confirmIncomplete('Trotzdem kopieren?') })),
        );

    const toggle = h(
      'button',
      {
        type: 'button',
        class: 'preview-toggle',
        'aria-expanded': String(previewOpen),
        'aria-controls': 'preview-body',
        'aria-label': previewOpen ? 'Vorschau schliessen' : 'Vorschau öffnen',
      },
      h('span', { class: 'preview-toggle-label' }, 'Vorschau'),
      h('span', { class: 'preview-chev', 'aria-hidden': 'true' }),
    );
    const preview = h(
      'section',
      { class: 'preview' + (previewOpen ? ' is-open' : ''), id: 'preview', 'aria-labelledby': 'preview-h' },
      h('h3', { id: 'preview-h', class: 'sr-only' }, 'Vorschau'),
      h('div', { class: 'preview-head' }, progressEl, toggle),
      progressBar,
      peekEl,
      h(
        'div',
        { class: 'preview-body', id: 'preview-body' },
        chipsEl,
        entryBlock,
        h(
          'div',
          { class: 'cite-block' },
          h('h3', null, 'Fussnote (Kurzbeleg)'),
          footEl,
          h('div', { class: 'actions' }, copyButton('Fussnote kopieren', () => lastFootText, { selectTarget: () => footEl, confirm: confirmIncomplete('Trotzdem kopieren?') })),
        ),
      ),
    );
    const setPreviewOpen = (open: boolean) => {
      previewOpen = open;
      preview.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Vorschau schliessen' : 'Vorschau öffnen');
    };
    toggle.addEventListener('click', () => setPreviewOpen(!previewOpen));
    peekEl.addEventListener('click', () => setPreviewOpen(!previewOpen));
    preview.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && previewOpen) {
        setPreviewOpen(false);
        toggle.focus();
      }
    });

    const ctx: FormCtx = {
      type: d.type,
      data: d.data,
      confidence: d.confidence,
      unknown: d.unknown,
      onChange: (key: string) => {
        if (key === 'title' && !d.keywordTouched) {
          d.keyword = suggestKeyword(String(d.data.title ?? ''), d.data.authors as any);
          if (keywordInput) keywordInput.value = d.keyword;
        }
        refresh();
        scheduleSave();
      },
    };
    form = buildForm(specs, ctx, () => addBtn.focus());

    const typeLine = h(
      'p',
      { class: 'type-line' },
      'Quellentyp: ',
      h('strong', null, TYPE_LABELS[d.type]),
      ' ',
      h(
        'button',
        {
          type: 'button',
          class: 'btn-text',
          onclick: () => {
            chooserOpen = true;
            chooserFromForm = true;
            renderResult('none');
          },
        },
        'Typ ändern',
      ),
    );

    const heading = d.editingId ? 'Eintrag bearbeiten' : d.origin === 'manual' ? 'Quelle erfassen' : 'Zitat prüfen';
    const hasLow = Object.values(d.confidence).includes('low');

    append(
      resultBox,
      h('h2', { id: 'result-h', tabindex: '-1' }, heading),
      typeLine,
      preview,
      warnEl,
      BOOK_TYPES.has(d.type) ? isbnBox() : null,
      h('h3', { class: 'form-h' }, 'Angaben zur Quelle'),
      hasLow ? h('p', { class: 'hint' }, 'Grau gestrichelte Felder wurden unsicher erkannt. Bitte mit der Quelle vergleichen.') : null,
      form.el,
      extras.childElementCount ? h('div', { class: 'foot-extras-box' }, h('h3', { class: 'form-h' }, 'Für die Fussnote'), extras) : null,
      h(
        'div',
        { class: 'actions actions-main' },
        addBtn,
        h('button', { type: 'button', class: 'btn-text', onclick: () => void discard() }, 'Verwerfen'),
        h('span', { class: 'kbd-tip small muted' }, 'Tipp: ', h('kbd', null, 'Strg'), ' / ', h('kbd', null, '⌘'), ' + ', h('kbd', null, 'Enter'), ' fügt hinzu.'),
      ),
    );
    refresh();
    updatePreview();
    if (focus === 'heading') {
      const fresh = d.origin === 'manual' && !d.editingId;
      resultBox.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
      if (fresh) {
        // Frisch gewählter Typ: gleich ins erste Feld, damit man sofort tippen kann
        const first = resultBox.querySelector<HTMLElement>('.form-fields input:not([type="checkbox"]):not([type="date"]):not([disabled]), .form-fields textarea');
        if (first && (window.matchMedia?.('(pointer: fine)').matches ?? true)) first.focus({ preventScroll: true });
        else document.getElementById('result-h')?.focus({ preventScroll: true });
      } else document.getElementById('result-h')?.focus({ preventScroll: true });
      announce(fresh ? `Quellentyp ${TYPE_LABELS[d.type]}. Bitte Angaben ausfüllen.` : 'Ergebnis bereit. Bitte Angaben prüfen.');
    }
  }

  function reducedMotion(): boolean {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  // ---------- ISBN-Übernahme im Buchformular ----------
  function isbnBox(): HTMLElement {
    const input = h('input', {
      type: 'text',
      id: 'isbn-in',
      inputmode: 'numeric',
      autocomplete: 'off',
      autocapitalize: 'none',
      spellcheck: 'false',
      enterkeyhint: 'go',
      placeholder: 'z. B. 978-3-406-78048-9',
      'aria-describedby': 'isbn-hint isbn-note',
      value: draft && typeof draft.data.isbn === 'string' ? draft.data.isbn : '',
    });
    const note = h('p', { class: 'isbn-note', id: 'isbn-note', role: 'status', 'aria-live': 'polite' }, isbnNote);
    const btn = h('button', { type: 'button', class: 'btn btn-secondary' }, 'Angaben übernehmen');
    const go = async () => {
      if (!draft) return;
      const d = draft;
      const raw = sanitizeInput(input.value);
      if (!raw) {
        note.textContent = 'Bitte zuerst die ISBN eingeben (steht meist hinten auf dem Buch oder im Impressum).';
        input.focus();
        return;
      }
      const det = detectInput(raw);
      if (!det.ok || det.kind !== 'isbn') {
        note.textContent = det.ok ? 'Das sieht nicht wie eine ISBN aus (10 oder 13 Ziffern).' : det.error;
        input.focus();
        return;
      }
      btn.disabled = true;
      note.textContent = 'Suche Angaben …';
      let res;
      try {
        res = await resolveSource(raw);
      } catch {
        res = { ok: false as const, error: 'Unerwarteter Fehler.' };
      }
      if (draft !== d) return;
      if (!res.ok) {
        btn.disabled = false;
        note.textContent = res.error;
        return;
      }
      const filled = fillEmpty(d, res.source);
      isbnNote = filled.length
        ? `Übernommen: ${filled.join(', ')}. Bitte kurz mit dem Buch vergleichen.`
        : res.source.title
          ? 'Alle Felder waren schon ausgefüllt, es wurde nichts überschrieben.'
          : 'Zu dieser ISBN wurden keine Angaben gefunden. Bitte von Hand ausfüllen.';
      renderResult('none');
      document.getElementById('isbn-in')?.focus({ preventScroll: true });
      announce(isbnNote);
      scheduleSave();
    };
    btn.addEventListener('click', () => void go());
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        void go();
      }
    });
    return h(
      'div',
      { class: 'isbn-box' },
      h('label', { for: 'isbn-in' }, 'ISBN eingeben und Angaben übernehmen'),
      h('p', { class: 'hint', id: 'isbn-hint' }, 'Füllt nur leere Felder. Dabei wird die ISBN an öffentliche Bücherdienste (Open Library, Google Books) geschickt.'),
      h('div', { class: 'isbn-row' }, input, btn),
      note,
    );
  }

  /** Übernimmt Angaben nur in leere Felder. Gibt die Namen der gefüllten Felder zurück. */
  function fillEmpty(d: Draft, src: SourceData): string[] {
    const specs = FIELDS_BY_TYPE[d.type];
    const label = (k: string) => {
      const s = specs.find((x) => String(x.key) === k);
      return s ? shortLabel(s.label) : k === 'isbn' ? 'ISBN' : k;
    };
    const filled: string[] = [];
    const empty = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim());
    for (const k of ['title', 'subtitle', 'publisher', 'place', 'edition', 'isbn', 'doi', 'containerTitle'] as const) {
      const v = src[k];
      if (!empty(v) && empty(d.data[k])) {
        d.data[k] = v;
        if (k !== 'isbn' && k !== 'doi') filled.push(label(k));
        if (src.confidence[k]) d.confidence[k] = src.confidence[k]!;
      }
    }
    const year = src.published?.year;
    const cur = d.data.published as { year?: number } | undefined;
    if (year && !cur?.year) {
      d.data.published = { ...src.published };
      d.unknown.delete('published');
      filled.push(label('published'));
    }
    const people = (v: unknown) => Array.isArray(v) && (v as { family?: string }[]).some((p) => p.family?.trim());
    const key = d.type === 'sammelband' ? 'editors' : 'authors';
    if (src.authors.length && !people(d.data[key])) {
      d.data[key] = src.authors.map((p) => ({ ...p }));
      filled.push(label(key));
    }
    if (d.data.title && !d.keywordTouched && !d.keyword) d.keyword = suggestKeyword(String(d.data.title), d.data.authors as any);
    return filled;
  }

  function compute() {
    const d = draft!;
    return buildPreview({
      type: d.type,
      specs: FIELDS_BY_TYPE[d.type],
      data: d.data,
      unknown: d.unknown,
      keyword: d.keyword,
      pages: d.pages,
      figureNumber: figureNumber(),
    });
  }

  function paintCite(el: HTMLElement, text: string, placeholders: string[]) {
    clear(el);
    for (const seg of splitPlaceholders(text, placeholders)) {
      el.append(seg.ph ? h('span', { class: 'ph' }, seg.text) : document.createTextNode(seg.text));
    }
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
    if (!draft || chooserOpen) return;
    const d = draft;
    const pv = compute();
    lastEntryText = pv.entry;
    lastFootText = pv.foot;
    lastMissing = pv.missing;
    paintCite(entryEl, pv.entry, pv.placeholders);
    paintCite(footEl, pv.foot, pv.placeholders);
    paintCite(peekEl, ENTRY_NOT_IN_LIST.has(d.type) ? pv.foot : pv.entry, pv.placeholders);

    const required = FIELDS_BY_TYPE[d.type].filter((s) => s.required && String(s.key) !== 'vgl');
    const open = pv.missing.length;
    progressEl.textContent = open === 0 ? 'Alles Nötige ausgefüllt ✓' : open === 1 ? 'Noch 1 Pflichtangabe offen' : `Noch ${open} Pflichtangaben offen`;
    progressEl.classList.toggle('is-done', open === 0);
    progressBar.max = Math.max(1, required.length);
    progressBar.value = required.length - open;
    clear(chipsEl);
    chipsEl.hidden = open === 0;
    if (open) {
      chipsEl.append('Fehlt noch: ');
      pv.missing.forEach((s, i) => {
        if (i) chipsEl.append(', ');
        chipsEl.append(h('button', { type: 'button', class: 'chip', onclick: () => form?.focusField(String(s.key)) }, shortLabel(s.label)));
      });
    }

    const all: string[] = [];
    // Beim freien Erfassen zeigen Platzhalter und Fortschritt schon, was fehlt: «fehlt»-Hinweise wären doppelt.
    const dup = (w: string) => d.origin === 'manual' && /fehlt|eingesetzt/.test(w);
    for (const w of [...d.warnings, ...pv.entryWarnings.filter((x) => !dup(x)), ...pv.footWarnings.filter((x) => !dup(x))]) if (!all.includes(w)) all.push(w);
    clear(warnEl);
    if (all.length) {
      warnEl.append(h('p', { class: 'warn-h' }, 'Bitte beachten:'), h('ul', null, ...all.map((w) => h('li', null, w))));
      warnEl.classList.add('has');
    } else warnEl.classList.remove('has');
  }

  async function discard(silent = false) {
    if (!silent && draft && hasUserContent(draft.data) && !(await confirmDialog('Diesen Entwurf verwerfen? Deine Eingaben gehen verloren.', 'Verwerfen', 'Zurück'))) return;
    window.clearTimeout(saveTimer);
    clearDraft();
    draft = null;
    chooserOpen = false;
    isbnNote = '';
    renderResult('none');
    input.focus();
  }

  // ---------- Quellenverzeichnis ----------
  async function addToList() {
    if (!draft || ENTRY_NOT_IN_LIST.has(draft.type)) return;
    const d = draft;
    if (lastMissing.length) {
      const ok = await confirmDialog(
        `Es fehlen noch Pflichtangaben (${lastMissing.map((m) => shortLabel(m.label)).join(', ')}). Trotzdem zum Quellenverzeichnis hinzufügen?`,
        'Trotzdem hinzufügen',
        'Zurück zum Formular',
      );
      if (!ok) return;
    }
    if (draft !== d) return;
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
    window.clearTimeout(saveTimer);
    clearDraft();
    draft = null;
    chooserOpen = false;
    isbnNote = '';
    renderResult('none');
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
      listBox.append(h('p', { class: 'muted' }, 'Noch leer. Erstelle ein Zitat und füge es hinzu – die Einträge werden automatisch alphabetisch sortiert.'));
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
      unknown: new Set(),
      origin: 'edit',
    };
    chooserOpen = false;
    restoreBox.hidden = true;
    renderResult('heading');
  }

  async function remove(e: StoredEntry) {
    if (!(await confirmDialog('Diesen Eintrag löschen?', 'Löschen'))) return;
    list = list.filter((x) => x.id !== e.id);
    saveList(list);
    if (draft?.editingId === e.id) void discard(true);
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

  // Ctrl/Cmd+Enter: zum Quellenverzeichnis hinzufügen
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
    if (!draft || chooserOpen || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    void addToList();
  });

  // Bildschirmtastatur wahrscheinlich offen: feste Vorschau-Leiste ausblenden
  const vv = window.visualViewport;
  if (vv) {
    const check = () => document.body.classList.toggle('kbd-open', window.innerHeight - vv.height > 140);
    vv.addEventListener('resize', check);
  }

  function offerRestore() {
    const sd = loadDraft();
    if (!sd) return;
    const title = typeof sd.data.title === 'string' && sd.data.title.trim() ? ` «${sd.data.title.trim().slice(0, 60)}»` : '';
    const restore = h('button', { type: 'button', class: 'btn btn-primary' }, 'Wiederherstellen');
    const dismiss = h('button', { type: 'button', class: 'btn btn-secondary' }, 'Verwerfen');
    restore.addEventListener('click', () => {
      restoreBox.hidden = true;
      draft = {
        type: sd.type,
        data: sd.data,
        warnings: [],
        confidence: {},
        keyword: sd.keyword,
        keywordTouched: sd.keywordTouched,
        pages: sd.pages,
        editingId: null,
        unknown: new Set(sd.unknown),
        origin: 'manual',
      };
      if (!draft.data.accessed) draft.data.accessed = today();
      chooserOpen = false;
      renderResult('heading');
    });
    dismiss.addEventListener('click', () => {
      clearDraft();
      restoreBox.hidden = true;
      input.focus();
    });
    restoreBox.append(
      h('p', null, h('strong', null, 'Entwurf wiederherstellen?'), ` Du hast zuletzt eine Quelle begonnen: ${TYPE_LABELS[sd.type]}${title}.`),
      h('div', { class: 'actions' }, restore, dismiss),
    );
    restoreBox.hidden = false;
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
    } else {
      offerRestore();
    }
  }
}
