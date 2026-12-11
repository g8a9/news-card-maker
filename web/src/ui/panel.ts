// The settings panel (PLAN.md §9.3, §9.4): collapsible sections on desktop, tabs below 1024 px,
// generated entirely from the schema in controls/schema.ts.
import { h } from '../render/h.ts';
import type { AppState } from '../state/app-state.ts';
import {
  deletePreset,
  exportPresetsJson,
  importPresetsJson,
  loadPresets,
  savePreset,
} from '../state/persist.ts';
import type { Store } from '../state/store.ts';
import { buildControl, type ControlInstance, type PanelDeps } from './controls/build.ts';
import { SECTIONS } from './controls/schema.ts';
import { icon } from './icons.ts';

export interface Panel {
  element: HTMLElement;
  /** Opens the field's section and focuses its main input. */
  focusField(id: string): void;
}

const NARROW = '(max-width: 1023px)';

export function createPanel(store: Store<AppState>, deps: PanelDeps): Panel {
  const instances = new Map<
    string,
    { control: ControlInstance; section: string; visibleIf?: (s: AppState) => boolean }
  >();
  const narrow = window.matchMedia(NARROW);

  const sections = SECTIONS.map((section) => {
    const bodyId = `section-${section.id}`;
    const body = h('div', { class: 'section-body', id: bodyId });
    for (const spec of section.controls) {
      const control = buildControl(spec, store, deps);
      instances.set(spec.id, { control, section: section.id, visibleIf: spec.visibleIf });
      body.append(control.el);
    }
    const head = h(
      'button',
      {
        type: 'button',
        class: 'section-head',
        id: `${bodyId}-head`,
        'aria-expanded': 'true',
        'aria-controls': bodyId,
        on: {
          click: () =>
            store.set((s) => {
              const open = s.ui.openSections.includes(section.id);
              return {
                ...s,
                ui: {
                  ...s.ui,
                  openSections: open
                    ? s.ui.openSections.filter((x) => x !== section.id)
                    : [...s.ui.openSections, section.id],
                },
              };
            }),
        },
      },
      h('span', null, section.title),
      icon('chevron-down', 14),
    );
    const el = h(
      'section',
      { class: 'panel-section', dataset: { section: section.id } },
      h('h2', { class: 'section-title' }, head),
      body,
    );
    return { id: section.id, title: section.title, el, head, body };
  });

  // Presets (PLAN.md §10, M10): named styles kept in this browser, with JSON import/export so a
  // deck's look can move between machines. Built by hand rather than from the schema because it
  // is a list of actions, not a field of the card.
  const presetName = h('input', {
    id: 'preset-name',
    class: 'input preset-name',
    type: 'text',
    maxlength: '60',
    placeholder: 'Preset name, e.g. Lecture deck',
    'aria-label': 'Preset name',
  });
  const presetNote = h('p', { class: 'preset-note', role: 'status' });
  const presetList = h('div', { class: 'preset-list' });

  function renderPresets(): void {
    const presets = loadPresets();
    presetList.replaceChildren(
      ...(presets.length === 0
        ? [h('p', { class: 'preset-empty' }, 'No presets yet. Save the current style above.')]
        : presets.map((preset) =>
            h(
              'div',
              { class: 'preset-row' },
              h('span', { class: 'preset-row-name' }, preset.name),
              h(
                'button',
                {
                  type: 'button',
                  class: 'btn btn-ghost btn-sm',
                  'aria-label': `Apply preset ${preset.name}`,
                  on: {
                    click: () => {
                      store.set((s) => ({ ...s, style: preset.style }));
                      presetNote.textContent = `Applied “${preset.name}”.`;
                    },
                  },
                },
                'Apply',
              ),
              h(
                'button',
                {
                  type: 'button',
                  class: 'btn btn-ghost btn-sm',
                  'aria-label': `Delete preset ${preset.name}`,
                  on: {
                    click: () => {
                      deletePreset(preset.name);
                      renderPresets();
                      presetNote.textContent = `Deleted “${preset.name}”.`;
                    },
                  },
                },
                'Delete',
              ),
            ),
          )),
    );
  }

  const presetBody = h(
    'div',
    { class: 'section-body', id: 'section-presets' },
    h(
      'div',
      { class: 'preset-save-row' },
      presetName,
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-secondary btn-sm',
          on: {
            click: () => {
              const name = presetName.value.trim();
              if (name === '') {
                presetNote.textContent = 'Give the preset a name first.';
                presetName.focus();
                return;
              }
              savePreset(name, store.get().style);
              presetName.value = '';
              renderPresets();
              presetNote.textContent = `Saved “${name}”.`;
            },
          },
        },
        'Save current',
      ),
    ),
    presetList,
    h(
      'div',
      { class: 'preset-io-row' },
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-ghost btn-sm',
          on: {
            click: () => {
              const blob = new Blob([exportPresetsJson(loadPresets())], {
                type: 'application/json',
              });
              const url = URL.createObjectURL(blob);
              const a = h('a', { href: url, download: 'news-card-presets.json' });
              document.body.append(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            },
          },
        },
        'Export JSON',
      ),
      h(
        'label',
        { class: 'btn btn-ghost btn-sm preset-import' },
        'Import JSON',
        h('input', {
          type: 'file',
          class: 'preset-file',
          accept: 'application/json,.json',
          'aria-label': 'Import presets JSON file',
          on: {
            change: (event) => {
              const input = event.target as HTMLInputElement;
              const file = input.files?.[0];
              input.value = '';
              if (!file) return;
              void file.text().then((text) => {
                const result = importPresetsJson(text);
                if (!result.ok) {
                  presetNote.textContent = result.error;
                  return;
                }
                for (const preset of result.presets) savePreset(preset.name, preset.style);
                renderPresets();
                presetNote.textContent = `Imported ${result.presets.length} preset${
                  result.presets.length === 1 ? '' : 's'
                }.`;
              });
            },
          },
        }),
      ),
    ),
    presetNote,
  );
  const presetHead = h(
    'button',
    {
      type: 'button',
      class: 'section-head',
      id: 'section-presets-head',
      'aria-expanded': 'true',
      'aria-controls': 'section-presets',
      on: {
        click: () =>
          store.set((s) => {
            const open = s.ui.openSections.includes('presets');
            return {
              ...s,
              ui: {
                ...s.ui,
                openSections: open
                  ? s.ui.openSections.filter((x) => x !== 'presets')
                  : [...s.ui.openSections, 'presets'],
              },
            };
          }),
      },
    },
    h('span', null, 'Presets'),
    icon('chevron-down', 14),
  );
  sections.push({
    id: 'presets',
    title: 'Presets',
    el: h(
      'section',
      { class: 'panel-section', dataset: { section: 'presets' } },
      h('h2', { class: 'section-title' }, presetHead),
      presetBody,
    ),
    head: presetHead,
    body: presetBody,
  });
  renderPresets();

  const tabs = h(
    'div',
    { class: 'panel-tabs', role: 'tablist', 'aria-label': 'Settings sections' },
    ...sections.map((s) =>
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'panel-tab',
          id: `tab-${s.id}`,
          'aria-controls': `section-${s.id}`,
          dataset: { section: s.id },
          on: {
            click: () => store.set((st) => ({ ...st, ui: { ...st.ui, activeSection: s.id } })),
          },
        },
        s.title,
      ),
    ),
  );

  const element = h(
    'aside',
    { class: 'panel', 'aria-label': 'Card settings' },
    tabs,
    h('div', { class: 'panel-scroll' }, ...sections.map((s) => s.el)),
  );

  function update(): void {
    const state = store.get();
    const isNarrow = narrow.matches;
    element.toggleAttribute('inert', !state.article);
    element.classList.toggle('is-disabled', !state.article);
    for (const s of sections) {
      const open = isNarrow
        ? state.ui.activeSection === s.id
        : state.ui.openSections.includes(s.id);
      s.head.setAttribute('aria-expanded', String(open));
      s.body.hidden = !open;
      s.el.classList.toggle('is-open', open);
    }
    for (const tab of tabs.querySelectorAll<HTMLElement>('.panel-tab')) {
      const on = tab.dataset.section === state.ui.activeSection;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    }
    for (const { control, visibleIf } of instances.values()) {
      control.el.hidden = visibleIf ? !visibleIf(state) : false;
      control.update(state);
    }
  }

  store.subscribe((s) => s, update, { equals: () => false, immediate: true });
  narrow.addEventListener('change', update);
  update();

  return {
    element,
    focusField(id) {
      const found = instances.get(id);
      if (!found) return;
      store.set((s) => ({
        ...s,
        ui: {
          ...s.ui,
          activeSection: found.section,
          openSections: s.ui.openSections.includes(found.section)
            ? s.ui.openSections
            : [...s.ui.openSections, found.section],
        },
      }));
      store.flush();
      found.control.focus();
      found.control.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    },
  };
}
