import type { Check } from '@/types/quality-rules.types';
import type { RuleCondition, RuleConditionField } from '@/types/scoring-config.types';

/** What a check can look at. The API also knows businessValue, which is the description. */
export const PLACES = {
  title: 'Title',
  description: 'Description',
  acceptanceCriteria: 'Acceptance criteria',
  constraints: 'Constraints',
} as const;
export type Place = keyof typeof PLACES;

export const LISTS: readonly Place[] = ['acceptanceCriteria', 'constraints'];

export const TESTS = {
  any: 'mentions one of these words',
  all: 'mentions all of these words',
  filled: 'is filled in',
  atLeast: 'has at least this many entries',
} as const;
export type Test = keyof typeof TESTS;

/** What the check form edits. `old` is a condition from before this page, which it can keep. */
export interface CheckDraft {
  place: Place;
  test: Test | 'old';
  words: string;
  count: number;
}

const placeOf = (field: RuleConditionField): Place =>
  field === 'businessValue' ? 'description' : field;

const isPlural = (place: Place) => LISTS.includes(place);

export const splitWords = (words: string) => [
  ...new Set(
    words
      .split(',')
      .map((word) => word.trim())
      .filter(Boolean),
  ),
];

const quoted = (words: string[], join: string) =>
  words.map((word) => `"${word}"`).join(` ${join} `);

/** The sentence for a draft, such as: Title mentions "refund" or "money back" */
export function describeDraft({ place, test, words, count }: CheckDraft): string {
  const name = PLACES[place];
  const plural = isPlural(place);
  if (test === 'filled') return `${name} ${plural ? 'are' : 'is'} filled in`;
  if (test === 'atLeast') return `Has at least ${count} ${name.toLowerCase()}`;
  const found = splitWords(words);
  if (!found.length) return '';
  return `${name} ${plural ? 'mention' : 'mentions'} ${quoted(found, test === 'all' ? 'and' : 'or')}`;
}

export function toConditions({ place, test, words, count }: CheckDraft): Pick<
  Check,
  'conditions' | 'logicJoin'
> {
  if (test === 'filled') {
    return { conditions: [{ field: place, operator: 'isNotEmpty', value: '' }], logicJoin: null };
  }
  if (test === 'atLeast') {
    return {
      conditions: [{ field: place, operator: 'greaterThan', value: String(count - 1) }],
      logicJoin: null,
    };
  }
  return {
    conditions: splitWords(words).map((value) => ({ field: place, operator: 'contains', value })),
    logicJoin: test === 'all' ? 'AND' : 'OR',
  };
}

export function toDraft({ conditions, logicJoin }: Check): CheckDraft {
  const draft: CheckDraft = { place: 'title', test: 'old', words: '', count: 1 };
  const [first] = conditions;
  if (!first) return draft;
  draft.place = placeOf(first.field);
  const samePlace = conditions.every((condition) => placeOf(condition.field) === draft.place);
  const words = conditions.map((condition) => condition.value);
  if (
    samePlace &&
    conditions.every((condition) => condition.operator === 'contains') &&
    // Only if the words survive the way through the text field
    splitWords(words.join(', ')).join() === words.join()
  ) {
    const test = logicJoin === 'OR' || words.length === 1 ? 'any' : 'all';
    return { ...draft, test, words: words.join(', ') };
  }
  if (conditions.length > 1) return draft;
  if (first.operator === 'isNotEmpty') return { ...draft, test: 'filled' };
  const more = Number(first.value);
  if (first.operator === 'greaterThan' && isPlural(draft.place) && Number.isInteger(more) && more >= 0) {
    return { ...draft, test: 'atLeast', count: more + 1 };
  }
  return draft;
}

const OLD_TESTS: Record<RuleCondition['operator'], string> = {
  equals: 'equals',
  contains: 'mentions',
  greaterThan: 'is more than',
  lessThan: 'is less than',
  startsWith: 'starts with',
  endsWith: 'ends with',
  isEmpty: 'is empty',
  isNotEmpty: 'is filled in',
};

/** What a check looks for, for any condition that the API knows */
export function describeCheck(check: Check): string {
  const draft = toDraft(check);
  if (draft.test !== 'old') return describeDraft(draft);
  if (!check.conditions.length) return 'Looks for nothing, so it does not count';
  return check.conditions
    .map(({ field, operator, value }) =>
      [PLACES[placeOf(field)], OLD_TESTS[operator], value && `"${value}"`].filter(Boolean).join(' '),
    )
    .join(check.logicJoin === 'OR' ? ', or ' : ', and ');
}

export const countOf = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;
