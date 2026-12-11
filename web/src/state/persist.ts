// localStorage persistence (PLAN.md §10). Every access is wrapped: the app works without
// storage (private mode, quota, disabled cookies). M9 lands the privacy settings; M10 adds
// the last-used style, presets and history alongside them.
export interface PrivacySettings {
  /** Internet Archive fallback for blocked pages (default on, §5.8). */
  wayback: boolean;
  /** Discover feeds from the outlet homepage (default on, §5.8). */
  feedDiscovery: boolean;
  /** Google favicon fallback for logos (default off: a third party, §6.2). */
  googleFavicon: boolean;
}

export const DEFAULT_SETTINGS: PrivacySettings = {
  wayback: true,
  feedDiscovery: true,
  googleFavicon: false,
};

const SETTINGS_KEY = 'ncm.v1.settings';

export function loadSettings(): PrivacySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PrivacySettings>;
    return {
      wayback: typeof parsed.wayback === 'boolean' ? parsed.wayback : DEFAULT_SETTINGS.wayback,
      feedDiscovery:
        typeof parsed.feedDiscovery === 'boolean'
          ? parsed.feedDiscovery
          : DEFAULT_SETTINGS.feedDiscovery,
      googleFavicon:
        typeof parsed.googleFavicon === 'boolean'
          ? parsed.googleFavicon
          : DEFAULT_SETTINGS.googleFavicon,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: PrivacySettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable: the settings simply do not persist.
  }
}
