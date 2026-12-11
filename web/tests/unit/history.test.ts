// History list logic (PLAN.md §10, M10): newest first, same-URL refresh, cap of 30.
// The IndexedDB wrapper itself is exercised end to end in tests/e2e/persistence.spec.ts
// (jsdom has no IndexedDB).
import { describe, expect, it } from 'vitest';
import { defaultStyle } from '../../src/render/style.ts';
import { type HistoryItem, insertHistoryItem } from '../../src/state/history.ts';

const item = (url: string, createdAt: number): HistoryItem => ({
  url,
  title: `Title ${url}`,
  siteName: 'Example',
  date: '2026-11-06',
  style: defaultStyle(),
  overrides: {},
  createdAt,
});

describe('insertHistoryItem', () => {
  it('orders newest first', () => {
    let items: HistoryItem[] = [];
    items = insertHistoryItem(items, item('https://a.test/1', 100));
    items = insertHistoryItem(items, item('https://a.test/2', 200));
    items = insertHistoryItem(items, item('https://a.test/3', 150));
    expect(items.map((x) => x.url)).toEqual([
      'https://a.test/2',
      'https://a.test/3',
      'https://a.test/1',
    ]);
  });

  it('refreshes the same URL instead of duplicating it', () => {
    let items = [item('https://a.test/1', 100), item('https://a.test/2', 200)];
    const refreshed = { ...item('https://a.test/1', 300), title: 'New title for 1' };
    items = insertHistoryItem(items, refreshed);
    expect(items).toHaveLength(2);
    expect(items[0]?.url).toBe('https://a.test/1');
    expect(items[0]?.title).toBe('New title for 1');
  });

  it('caps the list at 30, dropping the oldest', () => {
    let items: HistoryItem[] = [];
    for (let i = 0; i < 35; i++) items = insertHistoryItem(items, item(`https://a.test/${i}`, i));
    expect(items).toHaveLength(30);
    expect(items[0]?.url).toBe('https://a.test/34');
    expect(items.at(-1)?.url).toBe('https://a.test/5');
  });
});
