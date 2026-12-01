/**
 * Personen-Editor: pro Person ein einziges Feld "Name" ("Max Muster", "Muster, Max", "von der Leyen, Ursula").
 * Darunter steht, wie der Name verstanden wurde; Nachname/Vorname lassen sich bei Bedarf einzeln bearbeiten.
 */
import type { Person } from '../types';
import { h, nextId } from './dom';
import { describePerson, parsePersonInput, personToInput, splitPersonInput } from './person-input';
import { looksLikeOrganization } from '../metadata/names';

export interface PersonsFieldOptions {
  /** Anzeigename für Screenreader ("Autor/-in"). */
  label: string;
  describedBy: string;
  placeholder: string;
  /** Genau eine Person (z. B. befragte Person). */
  single: boolean;
  value: Person[];
  onChange: (list: Person[]) => void;
  /** Nach der letzten Person: Fokus auf das nächste Feld (Enter bei leerem Feld). */
  onDone?: () => void;
}

interface Row {
  raw: string;
  person: Person | null;
  /** true/false = von Hand gesetzt, undefined = automatisch erkannt. */
  org: boolean | undefined;
  detailOpen: boolean;
  id: string;
}

export function personsField(o: PersonsFieldOptions): HTMLElement {
  const rows: Row[] = (o.value.length ? o.value : [{ family: '' }]).map((p) => ({
    raw: personToInput(p),
    person: p.family ? { ...p } : null,
    org: p.isOrganization ? true : undefined,
    detailOpen: false,
    id: nextId('pr'),
  }));
  const root = h('div', { class: 'persons' });

  const persons = (): Person[] => rows.map((r) => r.person ?? { family: '' });
  const commit = () => o.onChange(persons());

  const understand = (r: Row): Person | null => {
    const t = r.raw.replace(/\s+/g, ' ').trim();
    if (!t) return null;
    if (r.org === true) return { family: t, isOrganization: true };
    const p = parsePersonInput(t);
    if (!p) return null;
    if (r.org === false && p.isOrganization) return { family: t };
    return p;
  };

  const focusInput = (i: number) => {
    const el = root.querySelectorAll<HTMLInputElement>('.person-input')[i];
    el?.focus();
  };

  function addRowAfter(i: number, people: Person[] = [{ family: '' }]) {
    const fresh = people.map<Row>((p) => ({ raw: personToInput(p), person: p.family ? p : null, org: p.isOrganization ? true : undefined, detailOpen: false, id: nextId('pr') }));
    rows.splice(i + 1, 0, ...fresh);
    render();
    commit();
    focusInput(i + fresh.length);
  }

  /** Mehrere Personen in einem Feld: auf Zeilen verteilen. */
  function expand(i: number, list: Person[]) {
    const row = rows[i]!;
    const [first, ...rest] = list;
    if (!first) return;
    row.raw = personToInput(first);
    row.person = first;
    row.org = first.isOrganization ? true : undefined;
    rows.splice(i + 1, 0, ...rest.map<Row>((p) => ({ raw: personToInput(p), person: p, org: p.isOrganization ? true : undefined, detailOpen: false, id: nextId('pr') })));
    render();
    commit();
    focusInput(i + list.length - 1);
  }

  function render() {
    root.textContent = '';
    rows.forEach((r, i) => {
      const base = r.id;
      const parsed = h('p', { class: 'person-parsed', id: base + '-p' });
      const input = h('input', {
        type: 'text',
        id: base + '-n',
        class: 'person-input',
        autocomplete: 'off',
        autocapitalize: 'words',
        spellcheck: 'false',
        enterkeyhint: o.single ? 'next' : 'next',
        placeholder: o.placeholder,
        'aria-describedby': `${o.describedBy} ${base}-p`.trim(),
      });
      input.value = r.raw;
      const fam = h('input', { type: 'text', id: base + '-f', class: 'person-fam', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'next' });
      const giv = h('input', { type: 'text', id: base + '-g', class: 'person-giv', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'next' });
      const org = h('input', { type: 'checkbox', id: base + '-o', checked: !!r.person?.isOrganization });
      const detail = h(
        'div',
        { class: 'person-detail', id: base + '-d', hidden: !r.detailOpen },
        h('div', { class: 'person-detail-f' }, h('label', { for: base + '-f' }, 'Nachname'), fam),
        h('div', { class: 'person-detail-g' }, h('label', { for: base + '-g' }, 'Vorname'), giv),
      );
      const famLabel = detail.querySelector('label[for$="-f"]')!;

      const paint = (skipInputs = false) => {
        const p = r.person;
        parsed.textContent = describePerson(p);
        parsed.hidden = !p;
        org.checked = !!p?.isOrganization;
        giv.disabled = !!p?.isOrganization;
        famLabel.textContent = p?.isOrganization ? 'Name der Organisation' : 'Nachname';
        if (!skipInputs) {
          fam.value = p?.family ?? '';
          giv.value = p?.given ?? '';
        }
      };
      paint();

      input.addEventListener('input', () => {
        r.raw = input.value;
        r.person = understand(r);
        paint();
        commit();
      });
      input.addEventListener('paste', (e) => {
        const text = e.clipboardData?.getData('text') ?? '';
        if (!/\n|;|\sund\s|\s&\s|\sand\s|,.+,/i.test(text)) return;
        const list = splitPersonInput(text);
        if (list.length < 2 || o.single) return;
        e.preventDefault();
        if (r.raw.trim()) addRowAfter(i, list);
        else expand(i, list);
      });
      const maybeSplit = (): boolean => {
        if (o.single || r.org === true) return false;
        const t = r.raw.trim();
        if (!t || looksLikeOrganization(t)) return false;
        const list = splitPersonInput(t);
        if (list.length < 2) return false;
        expand(i, list);
        return true;
      };
      input.addEventListener('change', () => {
        maybeSplit();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        if (maybeSplit()) return;
        if (i < rows.length - 1) return focusInput(i + 1);
        if (!o.single && r.raw.trim()) return addRowAfter(i);
        o.onDone?.();
      });

      fam.addEventListener('input', () => {
        const p: Person = { ...(r.person ?? { family: '' }), family: fam.value };
        if (!p.isOrganization && !p.given) delete p.given;
        r.person = p.family || p.given ? p : null;
        r.raw = r.person ? personToInput(r.person) : '';
        input.value = r.raw;
        paint(true);
        commit();
      });
      giv.addEventListener('input', () => {
        const p: Person = { ...(r.person ?? { family: '' }), given: giv.value };
        if (!giv.value) delete p.given;
        r.person = p.family || p.given ? p : null;
        r.raw = r.person ? personToInput(r.person) : '';
        input.value = r.raw;
        paint(true);
        commit();
      });
      org.addEventListener('change', () => {
        r.org = org.checked;
        if (!r.raw.trim() && r.person) r.raw = personToInput(r.person);
        r.person = understand(r);
        paint();
        commit();
      });

      const toggle = h(
        'button',
        {
          type: 'button',
          class: 'btn-text',
          'aria-expanded': String(r.detailOpen),
          'aria-controls': base + '-d',
        },
        r.detailOpen ? 'Einzelfelder ausblenden' : 'Nachname/Vorname einzeln',
      );
      toggle.addEventListener('click', () => {
        r.detailOpen = !r.detailOpen;
        detail.hidden = !r.detailOpen;
        toggle.setAttribute('aria-expanded', String(r.detailOpen));
        toggle.textContent = r.detailOpen ? 'Einzelfelder ausblenden' : 'Nachname/Vorname einzeln';
        if (r.detailOpen) fam.focus();
      });

      const remove =
        !o.single && rows.length > 1
          ? h(
              'button',
              {
                type: 'button',
                class: 'btn-text danger',
                'aria-label': `Person ${i + 1} entfernen`,
                onclick: () => {
                  rows.splice(i, 1);
                  render();
                  commit();
                  focusInput(Math.max(0, i - 1));
                },
              },
              'Entfernen',
            )
          : null;

      root.append(
        h(
          'div',
          { class: 'person-row', role: 'group', 'aria-label': o.single ? o.label : `${o.label}, Person ${i + 1}` },
          h('label', { for: base + '-n', class: 'person-label' }, rows.length > 1 ? `Person ${i + 1}` : 'Name'),
          input,
          parsed,
          h('div', { class: 'person-actions' }, toggle, h('span', { class: 'person-org' }, org, h('label', { for: base + '-o' }, 'Organisation')), remove),
          detail,
        ),
      );
    });
    if (!o.single) {
      root.append(
        h(
          'button',
          {
            type: 'button',
            class: 'btn-text person-add',
            onclick: () => addRowAfter(rows.length - 1),
          },
          '+ Weitere Person hinzufügen',
        ),
      );
    }
  }

  render();
  return root;
}
