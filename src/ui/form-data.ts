import type { CitationData } from '../citation';
import type { Person } from '../types';
import { normalizeUrl } from '../metadata';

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
