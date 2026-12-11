// Privacy settings (PLAN.md §10, §5.8): the optional fallbacks, switchable. Stored locally
// (state/persist.ts); nothing leaves the browser except the requests each toggle allows.
import { h } from '../../render/h.ts';
import type { AppState } from '../../state/app-state.ts';
import { type PrivacySettings, saveSettings } from '../../state/persist.ts';
import type { Store } from '../../state/store.ts';
import type { DialogContent } from './host.ts';

const ROWS: Array<{ key: keyof PrivacySettings; label: string; help: string }> = [
  {
    key: 'wayback',
    label: 'Internet Archive fallback',
    help: 'When a site blocks reading, look for a saved copy of the page at web.archive.org.',
  },
  {
    key: 'feedDiscovery',
    label: 'Homepage feed discovery',
    help: 'When a site blocks reading, fetch its homepage to find its RSS or Atom feed.',
  },
  {
    key: 'googleFavicon',
    label: 'Google favicon fallback',
    help: 'When no logo was found, ask Google for the site’s favicon. Sends the site address to Google.',
  },
];

function switchButton(
  label: string,
  initial: boolean,
  onToggle: (next: boolean) => void,
): HTMLButtonElement & { set(on: boolean): void } {
  const btn = h(
    'button',
    {
      type: 'button',
      role: 'switch',
      class: 'switch',
      'aria-checked': String(initial),
      'aria-label': label,
    },
    h('span', { class: 'switch-knob' }),
  ) as HTMLButtonElement & { set(on: boolean): void };
  btn.addEventListener('click', () => onToggle(btn.getAttribute('aria-checked') !== 'true'));
  btn.set = (on) => btn.setAttribute('aria-checked', String(on));
  return btn;
}

export function settingsDialog(store: Store<AppState>): DialogContent {
  const rows = ROWS.map(({ key, label, help }) => {
    const btn = switchButton(label, store.get().settings[key], (next) => {
      const settings = { ...store.get().settings, [key]: next };
      store.set((s) => ({ ...s, settings }));
      saveSettings(settings);
      btn.set(next);
    });
    return h(
      'div',
      { class: 'settings-row' },
      h(
        'div',
        null,
        h('span', { class: 'settings-label' }, label),
        h('p', { class: 'dialog-note settings-help' }, help),
      ),
      btn,
    );
  });
  return {
    title: 'Settings',
    body: h(
      'div',
      { class: 'dialog-body' },
      ...rows,
      h(
        'p',
        { class: 'dialog-note' },
        'Settings are stored in this browser only. The fetch service sees every request either way, as the privacy table in the README describes.',
      ),
    ),
  };
}
