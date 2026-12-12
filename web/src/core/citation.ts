// Citations (PLAN.md §15 E4): build a citation string from a card's fields in six formats.
// Pure and DOM-free like the rest of core/. Missing pieces (no author, no date, …) are omitted
// rather than rendering placeholders — except APA's "(n.d.)", which the style requires.
import type { PartialDate } from './types.ts';

export interface CitationInput {
  /** Headline with highlight markers already stripped. */
  title: string;
  siteName: string | null;
  authors: string[];
  published: PartialDate | null;
  /** Full citation URL; '' when the card has none. */
  url: string;
  /** Access date, for BibTeX `urldate`. */
  accessed: Date;
}

export type CitationFormat = 'plain' | 'markdown' | 'apa' | 'mla' | 'chicago' | 'bibtex';

export const CITATION_FORMATS: Array<{ id: CitationFormat; label: string }> = [
  { id: 'plain', label: 'Plain text' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'apa', label: 'APA 7' },
  { id: 'mla', label: 'MLA 9' },
  { id: 'chicago', label: 'Chicago' },
  { id: 'bibtex', label: 'BibTeX' },
];

const noTrail = (s: string): string => s.replace(/\.+$/, '').trim();
const sentenceEnd = (s: string): string => `${noTrail(s)}.`;

function nameParts(name: string): { given: string[]; surname: string } {
  const tokens = name.trim().split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) return { given: [], surname: tokens[0] ?? '' };
  return { given: tokens.slice(0, -1), surname: tokens[tokens.length - 1] as string };
}

const initials = (given: string[]): string =>
  given.map((g) => `${(g[0] ?? '').toUpperCase()}.`).join(' ');

const invertedWithInitials = (name: string): string => {
  const { given, surname } = nameParts(name);
  return given.length > 0 ? `${surname}, ${initials(given)}` : surname;
};

const invertedFull = (name: string): string => {
  const { given, surname } = nameParts(name);
  return given.length > 0 ? `${surname}, ${given.join(' ')}` : surname;
};

/** APA: one inverted, two joined with &, three or more as first author + et al. */
function apaAuthors(authors: string[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return invertedWithInitials(authors[0] as string);
  if (authors.length === 2)
    return `${invertedWithInitials(authors[0] as string)}, & ${invertedWithInitials(authors[1] as string)}`;
  return `${invertedWithInitials(authors[0] as string)}, et al.`;
}

/** MLA/Chicago bibliography: first author inverted, the rest natural; 3+ → first + et al. */
function leadAuthors(authors: string[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return invertedFull(authors[0] as string);
  if (authors.length === 2) return `${invertedFull(authors[0] as string)}, and ${authors[1]}`;
  return `${invertedFull(authors[0] as string)}, et al.`;
}

/** APA sentence case: first word (and the word after a colon) capitalised, the rest lowered
 * unless the word carries its own capitals (acronyms, proper names). */
function sentenceCase(title: string): string {
  const words = noTrail(title).split(/\s+/);
  return words
    .map((word, i) => {
      const afterColon = i > 0 && (words[i - 1] as string).endsWith(':');
      const hasInnerCap = /[A-Z]/.test(word.slice(1)) || /[A-Z]{2,}/.test(word);
      if (i === 0 || afterColon) {
        return hasInnerCap ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return hasInnerCap ? word : word.toLowerCase();
    })
    .join(' ');
}

const MONTHS_SHORT = [
  'Jan.',
  'Feb.',
  'Mar.',
  'Apr.',
  'May',
  'June',
  'July',
  'Aug.',
  'Sept.',
  'Oct.',
  'Nov.',
  'Dec.',
];
const MONTHS_MACRO = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

const bibEscape = (s: string): string => s.replace(/([&%$#_{}])/g, '\\$1');

const STOPWORDS = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'at', 'to', 'for', 'and', '&']);
function bibKey(input: CitationInput): string {
  const surname = input.authors[0] ? nameParts(input.authors[0]).surname : '';
  const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const firstWord =
    input.title
      .split(/\s+/)
      .map(slug)
      .find((w) => w !== '' && !STOPWORDS.has(w)) ?? 'web';
  const year = input.published?.y ?? '';
  return `${slug(surname) || 'web'}${year}${firstWord}`;
}

export function formatCitation(format: CitationFormat, input: CitationInput): string {
  const title = noTrail(input.title);
  const site = input.siteName?.trim() ?? '';
  const url = input.url.trim();
  const year = input.published?.y ?? null;
  const authors = input.authors.map((a) => a.trim()).filter(Boolean);

  switch (format) {
    case 'plain': {
      const head = authors.length > 0 ? `${authors.join(', ')}${year ? ` (${year})` : ''}. ` : '';
      const yearBit = authors.length === 0 && year ? ` (${year}). ` : '';
      return `${head}${sentenceEnd(title)}${authors.length === 0 ? yearBit : ' '}${site ? `${site}. ` : ''}${url}`.trim();
    }
    case 'markdown': {
      const head =
        authors.length > 0
          ? `${authors.join(', ')}${year ? ` (${year})` : ''}. `
          : year
            ? `(${year}). `
            : '';
      const linked = url ? `[${title}](${url})` : title;
      return `${head}${sentenceEnd(linked)}${site ? ` ${site}.` : ''}`.trim();
    }
    case 'apa': {
      const yearText = year ?? 'n.d.';
      const head =
        authors.length > 0
          ? `${apaAuthors(authors)} (${yearText}). `
          : `${sentenceCase(title)}. (${yearText}). `;
      const body = authors.length > 0 ? `${sentenceEnd(sentenceCase(title))} ` : '';
      return `${head}${body}${site ? `${site}. ` : ''}${url}`.trim();
    }
    case 'mla': {
      const head = authors.length > 0 ? `${sentenceEnd(leadAuthors(authors))} ` : '';
      const dateText = input.published
        ? `${input.published.d} ${MONTHS_SHORT[input.published.m - 1]} ${input.published.y}`
        : '';
      const tailBits = [site, dateText, url].filter(Boolean);
      const tail = tailBits.length > 0 ? `${tailBits.join(', ')}.` : '';
      return `${head}“${title}.” ${tail}`.trim();
    }
    case 'chicago': {
      const head = authors.length > 0 ? `${sentenceEnd(leadAuthors(authors))} ` : '';
      const yearBit = year ? `${year}. ` : '';
      const siteBit = site ? `${site}. ` : '';
      const urlBit = url ? `${url}.` : '';
      return `${head}${yearBit}“${title}.” ${siteBit}${urlBit}`.trim();
    }
    case 'bibtex': {
      const fields: string[] = [];
      if (authors.length > 0) fields.push(`  author = {${bibEscape(authors.join(' and '))}}`);
      fields.push(`  title = {${bibEscape(title)}}`);
      if (site) fields.push(`  organization = {${bibEscape(site)}}`);
      if (year) fields.push(`  year = {${year}}`);
      if (input.published) fields.push(`  month = ${MONTHS_MACRO[input.published.m - 1]}`);
      if (url) fields.push(`  url = {${url}}`);
      fields.push(`  urldate = {${input.accessed.toISOString().slice(0, 10)}}`);
      return `@online{${bibKey(input)},\n${fields.join(',\n')}\n}`;
    }
  }
}
