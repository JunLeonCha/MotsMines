import {
  isSingleWord,
  normalizeFrenchWord,
  type Rejection,
} from '../../../../packages/shared/src/index.js';

export type WordVerdict =
  { kind: 'accepted' | 'forbidden_word'; word: string } | { kind: 'rejected'; reason: Rejection };
export function validateWord(
  input: unknown,
  fragment: string,
  traps: readonly string[],
  used: ReadonlySet<string>,
  has: (word: string) => boolean,
): WordVerdict {
  if (typeof input !== 'string' || input.length > 128)
    return { kind: 'rejected', reason: 'invalid_format' };
  const word = normalizeFrenchWord(input);
  if (!isSingleWord(word)) return { kind: 'rejected', reason: 'invalid_format' };
  if (used.has(word)) return { kind: 'rejected', reason: 'already_used' };
  if (traps.includes(word)) return { kind: 'forbidden_word', word };
  if (!word.includes(fragment)) return { kind: 'rejected', reason: 'missing_fragment' };
  if (!has(word)) return { kind: 'rejected', reason: 'unknown_word' };
  return { kind: 'accepted', word };
}
