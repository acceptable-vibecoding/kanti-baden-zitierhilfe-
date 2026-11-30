import type { CitationData, CitationType } from '../citation';
import { FIELDS_BY_TYPE } from '../citation';
import { safeStorage } from './dom';

export const STORAGE_KEY = 'kbz.v1.list';

export interface StoredEntry {
  id: string;
  type: CitationType;
  data: CitationData;
  keyword?: string;
  pages?: string;
  added: number;
}

let memory: StoredEntry[] = [];
let persistent = true;

export const isPersistent = (): boolean => persistent;

const PERSON_LISTS = new Set(['authors', 'editors', 'writers', 'producers']);
const DATE_KEYS = new Set(['published', 'updated', 'accessed', 'communicationDate']);

const isRec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function cleanPerson(v: unknown): { family: string; given?: string; isOrganization?: boolean } | null {
  if (!isRec(v) || typeof v.family !== 'string') return null;
  const p: { family: string; given?: string; isOrganization?: boolean } = { family: v.family };
  if (typeof v.given === 'string') p.given = v.given;
  if (v.isOrganization === true) p.isOrganization = true;
  return p;
}

/** Prüft die Form gespeicherter Daten (der Speicher kann von Hand oder von älteren Versionen verändert sein). */
export function sanitizeData(raw: Record<string, unknown>): CitationData {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (PERSON_LISTS.has(k)) {
      if (Array.isArray(v)) out[k] = v.map(cleanPerson).filter(Boolean);
    } else if (k === 'interviewee') {
      const p = cleanPerson(v);
      if (p) out[k] = p;
    } else if (DATE_KEYS.has(k)) {
      if (isRec(v)) {
        const d: Record<string, number> = {};
        for (const part of ['year', 'month', 'day']) if (typeof v[part] === 'number' && Number.isFinite(v[part])) d[part] = v[part] as number;
        if (k === 'accessed' ? d.year && d.month && d.day : true) out[k] = d;
      }
    } else if (typeof v === 'string' || typeof v === 'boolean') {
      out[k] = v;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = String(v);
    }
  }
  if (!Array.isArray(out.authors)) out.authors = [];
  return out as CitationData;
}

function valid(e: unknown): e is StoredEntry {
  if (!e || typeof e !== 'object') return false;
  const o = e as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.type === 'string' &&
    o.type in FIELDS_BY_TYPE &&
    !!o.data &&
    typeof o.data === 'object' &&
    !Array.isArray(o.data)
  );
}

export function loadList(): StoredEntry[] {
  const s = safeStorage();
  if (!s) {
    persistent = false;
    return memory;
  }
  try {
    const raw = s.getItem(STORAGE_KEY);
    if (!raw) return (memory = []);
    const parsed = JSON.parse(raw) as { v?: number; items?: unknown[] };
    if (parsed?.v !== 1 || !Array.isArray(parsed.items)) return (memory = []);
    memory = parsed.items.filter(valid).map((e) => ({
      id: e.id,
      type: e.type,
      data: sanitizeData(e.data as Record<string, unknown>),
      keyword: typeof e.keyword === 'string' ? e.keyword : undefined,
      pages: typeof e.pages === 'string' ? e.pages : undefined,
      added: typeof e.added === 'number' ? e.added : 0,
    }));
  } catch {
    memory = [];
  }
  return memory;
}

export function saveList(items: StoredEntry[]): void {
  memory = items;
  const s = safeStorage();
  if (!s) {
    persistent = false;
    return;
  }
  try {
    s.setItem(STORAGE_KEY, JSON.stringify({ v: 1, items }));
    persistent = true;
  } catch {
    persistent = false;
  }
}

export function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return String(Date.now()) + Math.random().toString(36).slice(2);
  }
}

/** Schlüssel zur Dublettenerkennung (DOI > ISBN > URL). */
export function sourceKeys(d: CitationData): string[] {
  const keys: string[] = [];
  if (d.doi) keys.push('doi:' + d.doi.trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, ''));
  if (d.isbn) {
    const digits = d.isbn.replace(/[^0-9Xx]/g, '').toUpperCase();
    if (digits.length >= 10) keys.push('isbn:' + digits);
  }
  if (d.url) {
    try {
      const u = new URL(d.url.trim());
      u.hash = '';
      keys.push('url:' + u.host.toLowerCase() + u.pathname.replace(/\/+$/, '') + u.search);
    } catch {
      /* keine gültige URL */
    }
  }
  return keys;
}
