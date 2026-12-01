import type { CitationType, FieldSpec } from '../citation';
import type { DateParts, Person } from '../types';
import { dateField } from './date-field';
import { h, nextId, type Child } from './dom';
import { helpFor } from './field-help';
import { hasOptionalData, isRecommended, splitRequired, type Rec } from './completeness';
import { personsField } from './persons-field';

export interface FormCtx {
  type: CitationType;
  data: Rec;
  confidence: Record<string, 'high' | 'low'>;
  /** Datumsfelder, bei denen "Datum unbekannt (o.J.)" gewählt ist. */
  unknown: Set<string>;
  onChange: (key: string) => void;
}

export interface BuiltForm {
  el: HTMLElement;
  /** Springt zu einem Feld (Fokus, bei Bedarf wird "Weitere Angaben" geöffnet). */
  focusField(key: string): void;
}

const SINGLE_PERSON_KEYS = new Set(['interviewee']);
const NUMERIC_KEYS = new Set(['edition', 'issue', 'season', 'episode']);
const CAPS_NONE = new Set(['url', 'doi', 'isbn', 'account', 'lawAbbr']);
const CAPS_WORDS = new Set(['place', 'publisher', 'siteName', 'containerTitle', 'platform', 'country', 'dataSource', 'shotLocation', 'aiName', 'thesisType']);
const TODAY_KEYS = new Set(['accessed', 'communicationDate']);

/** Beschriftung ohne Format-Zusatz, den das Namensfeld überflüssig macht. */
function displayLabel(spec: FieldSpec): string {
  if (spec.kind === 'persons') return spec.label.replace(/\s*\((?:Nachname, Vorname)\)/, '');
  return spec.label;
}

function wrap(spec: FieldSpec, ctx: FormCtx, control: (id: string, describedBy: string) => Child, tag: 'div' | 'fieldset' = 'div'): HTMLElement {
  const id = nextId('f');
  const hintId = id + '-hint';
  const key = String(spec.key);
  const low = ctx.confidence[key] === 'low';
  const help = helpFor(ctx.type, spec);
  const lowNote = h('p', { class: 'low-note', id: id + '-low', hidden: !low }, 'Unsicher erkannt – bitte mit der Quelle vergleichen.');
  const hint = help.hint ? h('p', { class: 'hint', id: hintId }, help.hint) : null;
  const described = [help.hint ? hintId : '', id + '-low'].filter(Boolean).join(' ');
  const box = h(tag, { class: 'field' + (low ? ' is-low' : ''), 'data-key': key });
  const clearLow = () => {
    if (ctx.confidence[key] === 'low') {
      delete ctx.confidence[key];
      box.classList.remove('is-low');
      lowNote.hidden = true;
    }
  };
  box.addEventListener('input', clearLow);
  box.addEventListener('change', clearLow);
  const tagEl = isRecommended(ctx.type, spec) ? h('span', { class: 'opt-tag', 'aria-hidden': 'true' }, ' empfohlen') : null;
  if (tag === 'fieldset') box.append(h('legend', null, displayLabel(spec), tagEl));
  else box.append(h('label', { for: id }, displayLabel(spec), tagEl));
  if (hint) box.append(hint);
  box.append(lowNote);
  const c = control(id, described);
  if (c) box.append(typeof c === 'string' ? document.createTextNode(c) : c);
  return box;
}

function textControl(spec: FieldSpec, ctx: FormCtx, isLast: () => boolean, onEnterLast: () => void): (id: string, d: string) => Child {
  const key = String(spec.key);
  const help = helpFor(ctx.type, spec);
  return (id, described) => {
    const cur = ctx.data[key];
    const val = typeof cur === 'string' ? cur : '';
    if (spec.kind === 'longtext') {
      const ta = h('textarea', {
        id,
        name: key,
        rows: 3,
        autocomplete: 'off',
        spellcheck: 'true',
        placeholder: help.placeholder,
        'aria-describedby': described,
        'aria-required': spec.required ? 'true' : undefined,
      });
      ta.value = val;
      ta.addEventListener('input', () => {
        ctx.data[key] = ta.value;
        ctx.onChange(key);
      });
      return ta;
    }
    const numeric = NUMERIC_KEYS.has(key);
    const input = h('input', {
      id,
      name: key,
      type: 'text',
      'aria-describedby': described,
      autocomplete: 'off',
      spellcheck: 'false',
      inputmode: spec.kind === 'url' ? 'url' : numeric ? 'numeric' : undefined,
      autocapitalize: spec.kind === 'url' || CAPS_NONE.has(key) ? 'none' : CAPS_WORDS.has(key) ? 'words' : 'sentences',
      enterkeyhint: 'next',
      placeholder: help.placeholder,
      'aria-required': spec.required ? 'true' : undefined,
    });
    input.value = val;
    input.addEventListener('input', () => {
      ctx.data[key] = input.value;
      ctx.onChange(key);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.shiftKey && isLast()) {
        e.preventDefault();
        onEnterLast();
      }
    });
    return input;
  };
}

function checkboxField(spec: FieldSpec, ctx: FormCtx): HTMLElement {
  const key = String(spec.key);
  const id = nextId('f');
  const cb = h('input', { type: 'checkbox', id, checked: !!ctx.data[key] });
  cb.addEventListener('change', () => {
    ctx.data[key] = cb.checked;
    ctx.onChange(key);
  });
  return h('div', { class: 'field field-check', 'data-key': key }, cb, h('label', { for: id }, spec.label));
}

function dateControl(spec: FieldSpec, ctx: FormCtx): (id: string, d: string) => Child {
  const key = String(spec.key);
  const help = helpFor(ctx.type, spec);
  return (id, described) => {
    const cur = ctx.data[key] as DateParts | undefined;
    return dateField({
      id,
      describedBy: described,
      value: cur && cur.year ? cur : undefined,
      placeholder: help.placeholder ?? 'z. B. 12.03.2024',
      allowUnknown: key === 'published',
      unknown: ctx.unknown.has(key),
      today: TODAY_KEYS.has(key),
      requireFull: key === 'accessed',
      onChange: (parts, unknown) => {
        if (unknown) ctx.unknown.add(key);
        else ctx.unknown.delete(key);
        if (parts) ctx.data[key] = parts;
        else delete ctx.data[key];
        ctx.onChange(key);
      },
    });
  };
}

function personsControl(spec: FieldSpec, ctx: FormCtx, onDone: () => void): (id: string, d: string) => Child {
  const key = String(spec.key);
  const single = SINGLE_PERSON_KEYS.has(key);
  const help = helpFor(ctx.type, spec);
  return (_id, described) => {
    const v = ctx.data[key];
    const list: Person[] = Array.isArray(v) ? (v as Person[]) : single && v && typeof v === 'object' ? [v as Person] : [];
    const el = personsField({
      label: displayLabel(spec),
      describedBy: described,
      placeholder: help.placeholder ?? 'z. B. Muster, Max',
      single,
      value: list.map((p) => ({ ...p })),
      onChange: (next) => {
        ctx.data[key] = single ? (next[0] ?? { family: '' }) : next;
        ctx.onChange(key);
      },
      onDone,
    });
    if (!Array.isArray(v) && !single) ctx.data[key] = [{ family: '' }];
    return el;
  };
}

export function buildForm(specs: FieldSpec[], ctx: FormCtx, onDone: () => void): BuiltForm {
  const { primary: required, optional } = splitRequired(ctx.type, specs);
  const elements = new Map<string, HTMLElement>();

  const make = (spec: FieldSpec, group: FieldSpec[]): HTMLElement => {
    const key = String(spec.key);
    const isLast = () => group[group.length - 1] === spec;
    let el: HTMLElement;
    if (key === 'vgl') el = checkboxField(spec, ctx);
    else if (spec.kind === 'persons') el = wrap(spec, ctx, personsControl(spec, ctx, () => focusNext(spec, group)), 'fieldset');
    else if (spec.kind === 'date') el = wrap(spec, ctx, dateControl(spec, ctx));
    else el = wrap(spec, ctx, textControl(spec, ctx, isLast, onDone));
    elements.set(key, el);
    return el;
  };

  /** Enter im letzten Personenfeld: zum nächsten Feld der Gruppe, sonst fertig. */
  const focusNext = (spec: FieldSpec, group: FieldSpec[]) => {
    const i = group.indexOf(spec);
    for (const next of group.slice(i + 1)) {
      const target = elements.get(String(next.key))?.querySelector<HTMLElement>('input:not([type="checkbox"]):not([disabled]), textarea');
      if (target) return target.focus();
    }
    onDone();
  };

  const reqBox = h('div', { class: 'fields' });
  for (const s of required) reqBox.append(make(s, required));

  let details: HTMLDetailsElement | null = null;
  if (optional.length) {
    const optBox = h('div', { class: 'fields' });
    for (const s of optional) optBox.append(make(s, optional));
    details = h(
      'details',
      { class: 'optional', open: hasOptionalData(optional, ctx.data) },
      h('summary', null, 'Weitere Angaben (optional)'),
      optBox,
    ) as HTMLDetailsElement;
  }

  const el = h('div', { class: 'form-fields' }, reqBox, details);
  return {
    el,
    focusField(key) {
      const box = elements.get(key);
      if (!box) return;
      if (details && details.contains(box)) details.open = true;
      const target = box.querySelector<HTMLElement>('input:not([type="checkbox"]):not([type="date"]), textarea') ?? box;
      target.focus();
      box.scrollIntoView({ block: 'center' });
    },
  };
}
