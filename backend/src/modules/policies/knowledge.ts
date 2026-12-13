import { readdirSync, readFileSync } from 'node:fs';
import { packaged } from '../../shared/packaged.js';

/** The customer policies, written as Markdown in `backend/policies/`. */
const directory = () => packaged(new URL('../../../policies/', import.meta.url), 'policies/');

export interface PolicyDocument {
  slug: string;
  title: string;
  /** The line under the title. */
  summary: string;
  markdown: string;
  sections: { heading: string; text: string }[];
}

export interface Passage {
  id: string;
  slug: string;
  title: string;
  section: string;
  text: string;
}

function read(file: string, from: URL): PolicyDocument {
  const markdown = readFileSync(new URL(file, from), 'utf8').replaceAll('\r\n', '\n');
  const [head = '', ...rest] = markdown.split('\n## ');
  const [title = '', ...intro] = head.split('\n');
  return {
    slug: file.replace(/\.md$/, ''),
    title: title.replace(/^#\s*/, '').trim(),
    summary: intro.join(' ').trim(),
    markdown,
    sections: rest.map((part) => {
      const [heading = '', ...lines] = part.split('\n');
      return { heading: heading.trim(), text: lines.join('\n').trim() };
    }),
  };
}

let loaded: PolicyDocument[] | undefined;

/** Read once per process: the documents only change with a deployment. */
export function loadPolicies(): PolicyDocument[] {
  if (!loaded) {
    const from = directory();
    loaded = readdirSync(from)
      .filter((file) => file.endsWith('.md'))
      .sort()
      .map((file) => read(file, from));
  }
  return loaded;
}

const STOP_WORDS = new Set(
  (
    'a about am an and any are as at be been but by can could did do does for from get got had ' +
    'has have how i if in into is it its may me my not of on or our should so some than that the ' +
    'their them then there these they this to up us was we what when where which who will with ' +
    'would you your'
  ).split(' '),
);

/** Words customers use for something the documents call by another name. */
const SYNONYMS: Record<string, string> = {
  money: 'refund',
  kid: 'children',
  buy: 'book',
  purchase: 'book',
};

/** A small stemmer: enough for "cancel", "cancelled" and "cancellation" to meet. */
function stem(word: string): string {
  const base = word.replace(/(ations?|ings?|ed|s)$/, '');
  return (base.length >= 3 ? base : word).replace(/ll$/, 'l');
}

const tokens = (text: string): string[] =>
  (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((word) => !STOP_WORDS.has(word))
    .map((word) => stem(SYNONYMS[stem(word)] ?? word));

interface Indexed extends Passage {
  terms: string[];
}

let index: Indexed[] | undefined;

const buildIndex = (): Indexed[] =>
  loadPolicies().flatMap((policy) =>
    policy.sections.map(({ heading, text }, i) => ({
      id: `${policy.slug}#${i + 1}`,
      slug: policy.slug,
      title: policy.title,
      section: heading,
      text,
      // Titles and headings count twice: they say what a passage is about.
      terms: tokens(`${policy.title} ${policy.title} ${heading} ${heading} ${text}`),
    })),
  );

const MAX_PASSAGES = 4;
const K1 = 1.2;
const B = 0.75;

/** BM25 ranking of the policy sections against a question. No passage matches: empty list. */
export function retrieve(question: string): Passage[] {
  const passages = (index ??= buildIndex());
  const average = passages.reduce((sum, p) => sum + p.terms.length, 0) / passages.length;
  const wanted = [...new Set(tokens(question))];
  const rarity = new Map(
    wanted.map((term) => {
      const having = passages.filter((p) => p.terms.includes(term)).length;
      return [term, Math.log(1 + (passages.length - having + 0.5) / (having + 0.5))];
    }),
  );

  return passages
    .map((passage) => {
      const score = wanted.reduce((total, term) => {
        const count = passage.terms.filter((t) => t === term).length;
        const length = K1 * (1 - B + (B * passage.terms.length) / average);
        return total + (rarity.get(term)! * count * (K1 + 1)) / (count + length);
      }, 0);
      return { passage, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_PASSAGES)
    .map(({ passage: { terms: _terms, ...passage } }) => passage);
}
