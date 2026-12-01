/** Entwurf des aktuellen Formulars im localStorage (Schlüssel kbz.v1.draft). Jeder Zugriff ist abgesichert. */
import type { CitationType } from '../citation';
import { FIELDS_BY_TYPE } from '../citation';
import { safeStorage } from './dom';
import { sanitizeData } from './store';
import { cleanData } from './form-data';

export const DRAFT_KEY = 'kbz.v1.draft';

export interface StoredDraft {
  type: CitationType;
  data: Record<string, unknown>;
  keyword: string;
  keywordTouched: boolean;
  pages: string;
  unknown: string[];
  savedAt: number;
}

/** Hat die Person überhaupt etwas eingegeben (ausser dem vorbelegten Abrufdatum)? */
export function hasUserContent(data: Record<string, unknown>): boolean {
  const c = cleanData(data) as Record<string, unknown>;
  for (const [k, v] of Object.entries(c)) {
    if (k === 'accessed') continue;
    if (Array.isArray(v) && v.length === 0) continue;
    return true;
  }
  return false;
}

export function saveDraft(d: Omit<StoredDraft, 'savedAt'>): void {
  const s = safeStorage();
  if (!s) return;
  try {
    if (!hasUserContent(d.data)) {
      s.removeItem(DRAFT_KEY);
      return;
    }
    s.setItem(DRAFT_KEY, JSON.stringify({ v: 1, ...d, savedAt: Date.now() }));
  } catch {
    /* Speicher voll oder gesperrt: kein Entwurf */
  }
}

export function clearDraft(): void {
  const s = safeStorage();
  if (!s) return;
  try {
    s.removeItem(DRAFT_KEY);
  } catch {
    /* ignorieren */
  }
}

export function loadDraft(): StoredDraft | null {
  const s = safeStorage();
  if (!s) return null;
  try {
    const raw = s.getItem(DRAFT_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Record<string, unknown>;
    if (!p || p.v !== 1 || typeof p.type !== 'string' || !(p.type in FIELDS_BY_TYPE)) return null;
    if (!p.data || typeof p.data !== 'object' || Array.isArray(p.data)) return null;
    const data = sanitizeData(p.data as Record<string, unknown>) as Record<string, unknown>;
    if (!hasUserContent(data)) return null;
    return {
      type: p.type as CitationType,
      data,
      keyword: typeof p.keyword === 'string' ? p.keyword : '',
      keywordTouched: p.keywordTouched === true,
      pages: typeof p.pages === 'string' ? p.pages : '',
      unknown: Array.isArray(p.unknown) ? p.unknown.filter((x): x is string => typeof x === 'string') : [],
      savedAt: typeof p.savedAt === 'number' ? p.savedAt : 0,
    };
  } catch {
    return null;
  }
}
