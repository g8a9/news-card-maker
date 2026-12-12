// Copy citation (PLAN.md §15 E4): pick a format, we copy it and close. Formatting itself lives
// in core/citation.ts; this dialog only chooses.
import { CITATION_FORMATS, type CitationFormat } from '../../core/citation.ts';
import { h } from '../../render/h.ts';
import type { DialogContent } from './host.ts';

export interface CitationDialogDeps {
  copy(format: CitationFormat): void;
}

export function citationDialog(deps: CitationDialogDeps): DialogContent {
  return {
    title: 'Copy citation',
    body: h(
      'div',
      { class: 'dialog-body' },
      h(
        'p',
        { class: 'dialog-note' },
        'Built from this card’s headline, outlet, authors, date and link.',
      ),
      h(
        'div',
        { class: 'citation-list' },
        ...CITATION_FORMATS.map((f) =>
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-secondary citation-format',
              on: { click: () => deps.copy(f.id) },
            },
            f.label,
          ),
        ),
      ),
    ),
  };
}
