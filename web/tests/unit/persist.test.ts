// Privacy settings persistence (PLAN.md §10, M9 slice): defaults, round-trip, corruption.
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../../src/state/persist.ts';

beforeEach(() => localStorage.clear());

describe('loadSettings / saveSettings', () => {
  it('defaults when nothing is stored', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({
      wayback: true,
      feedDiscovery: true,
      googleFavicon: false,
    });
  });

  it('round-trips through localStorage', () => {
    saveSettings({ wayback: false, feedDiscovery: true, googleFavicon: true });
    expect(loadSettings()).toEqual({ wayback: false, feedDiscovery: true, googleFavicon: true });
  });

  it('falls back to defaults for corrupt or partial data', () => {
    localStorage.setItem('ncm.v1.settings', '{not json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);

    localStorage.setItem('ncm.v1.settings', JSON.stringify({ wayback: false, extra: 1 }));
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, wayback: false });

    localStorage.setItem('ncm.v1.settings', JSON.stringify({ wayback: 'yes' }));
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
