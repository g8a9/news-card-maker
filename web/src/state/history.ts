// Recent-cards history in IndexedDB (PLAN.md §10, M10): the last 30 cards with their style and a
// 400 px thumbnail, kept in this browser only. Fetched HTML is never stored. Every operation
// degrades to a no-op where IndexedDB is unavailable (private mode, jsdom tests).
import type { CardStyle } from '../render/style.ts';
import { defaultStyle } from '../render/style.ts';
import { type ShareOverrides, sanitiseStyle } from './share.ts';

export interface HistoryItem {
  id?: number;
  url: string;
  title: string;
  siteName: string | null;
  /** ISO calendar date (yyyy-mm-dd) as displayed, or null. */
  date: string | null;
  style: CardStyle;
  overrides: ShareOverrides;
  thumbnail?: Blob;
  createdAt: number;
}

export const MAX_HISTORY = 30;

const DB_NAME = 'ncm';
const STORE = 'history';

/**
 * The list after recording `item`: the same URL is refreshed (moved to the front with its new
 * style and thumbnail) instead of duplicated, newest first, capped at the limit.
 */
export function insertHistoryItem(
  items: HistoryItem[],
  item: HistoryItem,
  limit = MAX_HISTORY,
): HistoryItem[] {
  const rest = items.filter((x) => x.url !== item.url);
  const merged = [item, ...rest].sort((a, b) => b.createdAt - a.createdAt);
  return merged.slice(0, limit);
}

function toItem(raw: unknown): HistoryItem | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.url !== 'string' || r.url === '' || typeof r.title !== 'string') return null;
  const overrides: ShareOverrides = {};
  if (typeof r.overrides === 'object' && r.overrides !== null) {
    const o = r.overrides as Record<string, unknown>;
    for (const key of ['title', 'description', 'kicker', 'siteName'] as const) {
      if (typeof o[key] === 'string') overrides[key] = (o[key] as string).slice(0, 1000);
    }
    if (Array.isArray(o.authors))
      overrides.authors = o.authors.filter((a): a is string => typeof a === 'string').slice(0, 10);
  }
  return {
    id: typeof r.id === 'number' ? r.id : undefined,
    url: r.url.slice(0, 4000),
    title: r.title.slice(0, 500),
    siteName: typeof r.siteName === 'string' ? r.siteName.slice(0, 200) : null,
    date: typeof r.date === 'string' ? r.date.slice(0, 32) : null,
    style: sanitiseStyle(r.style, defaultStyle()),
    overrides,
    // Thumbnails are stored as ArrayBuffer + type (see writeAllHistory); a Blob written by an
    // older build is still understood.
    thumbnail:
      r.thumbBuf instanceof ArrayBuffer
        ? new Blob([r.thumbBuf], {
            type: typeof r.thumbType === 'string' ? r.thumbType : 'image/png',
          })
        : r.thumbnail instanceof Blob
          ? r.thumbnail
          : undefined,
    createdAt: typeof r.createdAt === 'number' ? r.createdAt : 0,
  };
}

// ---- IndexedDB plumbing ----------------------------------------------------------------------

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, 1);
    } catch {
      return resolve(null);
    }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE))
        request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

/** Newest first. Empty when history is unavailable. */
export async function listHistory(limit = MAX_HISTORY): Promise<HistoryItem[]> {
  try {
    const db = await openDb();
    if (!db) return [];
    const tx = db.transaction(STORE, 'readonly');
    const raw = await requestToPromise(tx.objectStore(STORE).getAll());
    if (!Array.isArray(raw)) return [];
    return raw
      .map(toItem)
      .filter((x): x is HistoryItem => x !== null)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * Replaces the whole store (at most 30 small items). Thumbnails cross the boundary as
 * ArrayBuffer + MIME type: Safari/WebKit refuse Blob values in IndexedDB (`UnknownError`,
 * reproduced in Playwright's WebKit), while ArrayBuffers round-trip everywhere.
 */
async function writeAllHistory(db: IDBDatabase, items: HistoryItem[]): Promise<void> {
  const stored: Array<Record<string, unknown>> = [];
  for (const entry of items) {
    const { id: _gone, thumbnail, ...rest } = entry;
    const record: Record<string, unknown> = { ...rest };
    if (thumbnail) {
      record.thumbBuf = await thumbnail.arrayBuffer();
      record.thumbType = thumbnail.type || 'image/png';
    }
    stored.push(record);
  }
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  store.clear();
  for (const record of stored) store.add(record);
  await new Promise<void>((resolve) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}

// Mutations are serialised: each rewrites the whole store from a snapshot, so a clear running
// against an in-flight update would otherwise resurrect the cleared entry (lost update).
let mutationChain: Promise<unknown> = Promise.resolve();
function serialised<T>(work: () => Promise<T>): Promise<T> {
  const run = mutationChain.then(work, work);
  mutationChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/**
 * Records a card, keeping the newest 30. The store is rewritten whole, which keeps the
 * refresh-and-trim logic in one pure function above.
 */
export function addHistory(item: HistoryItem): Promise<void> {
  return serialised(() => addHistoryInner(item));
}

async function addHistoryInner(item: HistoryItem): Promise<void> {
  try {
    const db = await openDb();
    if (!db) return;
    const merged = insertHistoryItem(await listHistory(), item);
    await writeAllHistory(db, merged);
  } catch {
    // History is a convenience; failing to record must never disturb the editor.
  }
}

export type HistoryPatch = Partial<
  Pick<HistoryItem, 'title' | 'siteName' | 'date' | 'style' | 'overrides' | 'thumbnail'>
>;

/**
 * Updates an existing entry's text/style in place (thumbnail and identity preserved, moved to
 * the front). Returns false when the URL was never recorded.
 */
export function updateHistory(url: string, patch: HistoryPatch): Promise<boolean> {
  return serialised(() => updateHistoryInner(url, patch));
}

async function updateHistoryInner(url: string, patch: HistoryPatch): Promise<boolean> {
  try {
    const db = await openDb();
    if (!db) return false;
    const current = await listHistory(MAX_HISTORY);
    const found = current.find((x) => x.url === url);
    if (!found) return false;
    const updated: HistoryItem = {
      ...found,
      ...(patch.title !== undefined ? { title: patch.title.slice(0, 500) } : {}),
      ...(patch.siteName !== undefined ? { siteName: patch.siteName?.slice(0, 200) ?? null } : {}),
      ...(patch.date !== undefined ? { date: patch.date?.slice(0, 32) ?? null } : {}),
      ...(patch.style !== undefined ? { style: sanitiseStyle(patch.style, defaultStyle()) } : {}),
      ...(patch.overrides !== undefined ? { overrides: patch.overrides } : {}),
      ...(patch.thumbnail !== undefined ? { thumbnail: patch.thumbnail } : {}),
      createdAt: Date.now(),
    };
    const rest = current.filter((x) => x.url !== url);
    await writeAllHistory(db, [updated, ...rest].slice(0, MAX_HISTORY));
    return true;
  } catch {
    return false;
  }
}

export function clearHistory(): Promise<void> {
  return serialised(() => clearHistoryInner());
}

async function clearHistoryInner(): Promise<void> {
  try {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Nothing to clear when there is no database.
  }
}
