import type { CitationData, FieldSpec } from '../citation';
import type { DateParts, Person } from '../types';
import { normalizeUrl } from '../metadata';
import { h, nextId, type Child } from './dom';

export interface FormCtx {
  data: Record<string, unknown>;
  confidence: Record<string, 'high' | 'low'>;
  onChange: (key: string) => void;
}

const SINGLE_PERSON_KEYS = new Set(['interviewee']);

function wrap(spec: FieldSpec, ctx: FormCtx, control: (id: string, describedBy: string) => Child, tag: 'div' | 'fieldset' = 'div'): HTMLElement {
  const id = nextId('f');
  const hintId = id + '-hint';
  const key = String(spec.key);
  const low = ctx.confidence[key] === 'low';
  const labelChildren: Child[] = [
    spec.label,
    spec.required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null,
    spec.required ? h('span', { class: 'sr-only' }, ' (Pflichtfeld)') : null,
  ];
  const lowNote = h('p', { class: 'low-note', id: id + '-low', hidden: !low }, 'Unsicher erkannt – bitte mit der Quelle vergleichen.');
  const hint = spec.hint ? h('p', { class: 'hint', id: hintId }, spec.hint) : null;
  const described = [spec.hint ? hintId : '', id + '-low'].filter(Boolean).join(' ');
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
  if (tag === 'fieldset') {
    box.append(h('legend', null, ...labelChildren));
  } else {
    box.append(h('label', { for: id }, ...labelChildren));
  }
  if (hint) box.append(hint);
  box.append(lowNote);
  const c = control(id, described);
  if (c) box.append(typeof c === 'string' ? document.createTextNode(c) : c);
  return box;
}

function textControl(spec: FieldSpec, ctx: FormCtx): (id: string, d: string) => Child {
  const key = String(spec.key);
  return (id, described) => {
    const common = {
      id,
      name: key,
      'aria-describedby': described,
      autocomplete: 'off',
      spellcheck: 'false',
    };
    const cur = ctx.data[key];
    const val = typeof cur === 'string' ? cur : '';
    if (spec.kind === 'longtext') {
      const ta = h('textarea', { ...common, rows: 3, spellcheck: 'true' });
      ta.value = val;
      ta.addEventListener('input', () => {
        ctx.data[key] = ta.value;
        ctx.onChange(key);
      });
      return ta;
    }
    const input = h('input', {
      ...common,
      type: 'text',
      inputmode: spec.kind === 'url' ? 'url' : undefined,
      autocapitalize: spec.kind === 'url' ? 'none' : undefined,
    });
    input.value = val;
    input.addEventListener('input', () => {
      ctx.data[key] = input.value;
      ctx.onChange(key);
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

function num(s: string): number | undefined {
  const t = s.trim();
  if (!/^\d{1,4}$/.test(t)) return undefined;
  return parseInt(t, 10);
}

function dateControl(spec: FieldSpec, ctx: FormCtx): (id: string, d: string) => Child {
  const key = String(spec.key);
  return (id, described) => {
    const cur = (ctx.data[key] as DateParts | undefined) ?? {};
    const mk = (suffix: string, label: string, val: number | undefined, max: number, w: string) => {
      const input = h('input', {
        type: 'text',
        inputmode: 'numeric',
        id: id + suffix,
        maxlength: max,
        class: 'date-' + w,
        autocomplete: 'off',
        'aria-describedby': described,
        value: val ? String(val) : '',
      });
      return { input, wrap: h('div', { class: 'date-part' }, h('label', { for: id + suffix }, label), input) };
    };
    const d = mk('-d', 'TT', cur.day, 2, 'dd');
    const m = mk('-m', 'MM', cur.month, 2, 'mm');
    const y = mk('-y', 'JJJJ', cur.year, 4, 'yyyy');
    const sync = () => {
      const day = num(d.input.value);
      const month = num(m.input.value);
      const year = num(y.input.value);
      d.input.setAttribute('aria-invalid', String(d.input.value.trim() !== '' && !(day && day >= 1 && day <= 31)));
      m.input.setAttribute('aria-invalid', String(m.input.value.trim() !== '' && !(month && month >= 1 && month <= 12)));
      y.input.setAttribute('aria-invalid', String(y.input.value.trim() !== '' && !(year && year >= 1000)));
      const parts: DateParts = {};
      if (year && year >= 1000) parts.year = year;
      if (month && month >= 1 && month <= 12) parts.month = month;
      if (day && day >= 1 && day <= 31) parts.day = day;
      if (Object.keys(parts).length) ctx.data[key] = parts;
      else delete ctx.data[key];
      ctx.onChange(key);
    };
    for (const p of [d, m, y]) p.input.addEventListener('input', sync);
    d.input.addEventListener('paste', (e) => {
      const t = e.clipboardData?.getData('text') ?? '';
      const mt = t.trim().match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/);
      if (!mt) return;
      e.preventDefault();
      d.input.value = mt[1]!;
      m.input.value = mt[2]!;
      y.input.value = mt[3]!;
      sync();
    });
    return h('div', { class: 'date-row', role: 'group', 'aria-label': spec.label }, d.wrap, m.wrap, y.wrap);
  };
}

function personsControl(spec: FieldSpec, ctx: FormCtx): (id: string, d: string) => Child {
  const key = String(spec.key);
  const single = SINGLE_PERSON_KEYS.has(key);
  return () => {
    const read = (): Person[] => {
      const v = ctx.data[key];
      if (Array.isArray(v)) return v as Person[];
      if (single && v && typeof v === 'object') return [v as Person];
      return [];
    };
    const list = read();
    if (list.length === 0) list.push({ family: '' });
    const store = () => {
      ctx.data[key] = single ? list[0] : list;
      ctx.onChange(key);
    };
    store();
    const rows = h('div', { class: 'persons' });
    const render = () => {
      rows.textContent = '';
      list.forEach((p, i) => {
        const base = nextId('p');
        const fam = h('input', { type: 'text', id: base + 'f', autocomplete: 'off', value: p.family });
        const giv = h('input', { type: 'text', id: base + 'g', autocomplete: 'off', value: p.given ?? '', disabled: !!p.isOrganization });
        const org = h('input', { type: 'checkbox', id: base + 'o', checked: !!p.isOrganization });
        fam.addEventListener('input', () => {
          p.family = fam.value;
          store();
        });
        giv.addEventListener('input', () => {
          p.given = giv.value;
          store();
        });
        org.addEventListener('change', () => {
          p.isOrganization = org.checked || undefined;
          giv.disabled = org.checked;
          if (org.checked) {
            giv.value = '';
            delete p.given;
          }
          famLabel.textContent = org.checked ? 'Name der Organisation' : single ? 'Nachname' : 'Nachname';
          store();
        });
        const famLabel = h('label', { for: base + 'f' }, p.isOrganization ? 'Name der Organisation' : 'Nachname');
        const remove =
          !single && list.length > 1
            ? h(
                'button',
                {
                  type: 'button',
                  class: 'btn-text',
                  'aria-label': `Person ${i + 1} entfernen`,
                  onclick: () => {
                    list.splice(i, 1);
                    store();
                    render();
                  },
                },
                'Entfernen',
              )
            : null;
        rows.append(
          h(
            'div',
            { class: 'person-row', role: 'group', 'aria-label': single ? spec.label : `Person ${i + 1}` },
            h('div', { class: 'person-name' }, famLabel, fam),
            h('div', { class: 'person-given' }, h('label', { for: base + 'g' }, 'Vorname'), giv),
            h('div', { class: 'person-org' }, org, h('label', { for: base + 'o' }, 'Organisation')),
            remove,
          ),
        );
      });
      if (!single) {
        rows.append(
          h(
            'button',
            {
              type: 'button',
              class: 'btn-text',
              onclick: () => {
                list.push({ family: '' });
                store();
                render();
                const inputs = rows.querySelectorAll<HTMLInputElement>('.person-name input');
                inputs[inputs.length - 1]?.focus();
              },
            },
            '+ Weitere Person hinzufügen',
          ),
        );
      }
    };
    render();
    return rows;
  };
}

export function buildFields(specs: FieldSpec[], ctx: FormCtx): HTMLElement {
  const root = h('div', { class: 'fields' });
  for (const spec of specs) {
    const key = String(spec.key);
    if (key === 'vgl') {
      root.append(checkboxField(spec, ctx));
    } else if (spec.kind === 'persons') {
      root.append(wrap(spec, ctx, personsControl(spec, ctx), 'fieldset'));
    } else if (spec.kind === 'date') {
      root.append(wrap(spec, ctx, dateControl(spec, ctx), 'fieldset'));
    } else {
      root.append(wrap(spec, ctx, textControl(spec, ctx)));
    }
  }
  return root;
}

/** Entfernt leere Werte, damit die Formatierer saubere Daten erhalten. */
export function cleanData(raw: Record<string, unknown>): CitationData {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string') {
      const t = v.trim();
      // URL überall gleich bereinigt: Vorschau und gespeicherter Eintrag nutzen beide cleanData().
      if (t) out[k] = k === 'url' ? normalizeUrl(t) : t;
    } else if (Array.isArray(v)) {
      const persons = (v as Person[])
        .map((p) => ({ ...p, family: (p.family ?? '').trim(), given: p.given?.trim() || undefined }))
        .filter((p) => p.family);
      if (persons.length) out[k] = persons;
      else if (k === 'authors') out[k] = [];
    } else if (v && typeof v === 'object') {
      if (k === 'interviewee') {
        const p = v as Person;
        if (p.family?.trim()) out[k] = { ...p, family: p.family.trim(), given: p.given?.trim() || undefined };
      } else if (Object.keys(v).length) out[k] = v;
    } else if (v !== undefined && v !== null && v !== false) {
      out[k] = v;
    }
  }
  if (!Array.isArray(out.authors)) out.authors = [];
  return out as CitationData;
}
