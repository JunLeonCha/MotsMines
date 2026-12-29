import { describe, it, expect } from 'vitest';
import {
  isSingleWord,
  normalizeFrenchWord,
  validNickname,
} from '../../packages/shared/src/index.js';
import { validateWord } from '../../apps/game-server/src/domain/word-validator.js';
describe('French normalization and admission', () => {
  it.each([
    [' ÉTÉ ', 'ete'],
    ['œuvre', 'oeuvre'],
    ['ŒUF', 'oeuf'],
    ['æquo', 'aequo'],
    ['français', 'francais'],
    ['e\u0301cole', 'ecole'],
  ])('normalizes %s', (a, b) => expect(normalizeFrenchWord(a)).toBe(b));
  it.each(['ab', 'a'.repeat(29), 'deux mots', 'porte-monnaie', 'l’arbre', '123', '😀', 'abc!'])(
    'rejects non-word %s',
    (w) => expect(isSingleWord(w)).toBe(false),
  );
  it('allows boundaries', () => {
    expect(isSingleWord('abc')).toBe(true);
    expect(isSingleWord('a'.repeat(28))).toBe(true);
  });
  it.each(['<script>', 'a', 'a'.repeat(21), 'nazi', null, 22, 'ab\ncd'])(
    'rejects nickname %s',
    (v) => expect(validNickname(v)).toBe(false),
  );
  it('accepts a safe French nickname', () => expect(validNickname('Élodie 42')).toBe(true));
});
describe('Deterministic validation order', () => {
  const has = (w: string) => ['orange', 'bananier', 'manger'].includes(w);
  const check = (input: unknown, used = new Set<string>()) =>
    validateWord(input, 'an', ['banane', 'manteau'], used, has);
  it('accepts the required example', () =>
    expect(check('ORANGE')).toEqual({ kind: 'accepted', word: 'orange' }));
  it('an unused trap overrides dictionary absence', () =>
    expect(check(' BÂNANE ')).toEqual({
      kind: 'forbidden_word',
      word: 'banane',
    }));
  it('traps match whole words', () => expect(check('bananier').kind).toBe('accepted'));
  it('never allows a previously proposed word, including a former trap', () =>
    expect(check('banane', new Set(['banane']))).toEqual({
      kind: 'rejected',
      reason: 'already_used',
    }));
  it('requires a contiguous fragment', () =>
    expect(check('pomme')).toEqual({ kind: 'rejected', reason: 'missing_fragment' }));
  it('rejects duplicates after normalization', () =>
    expect(check('orânge', new Set(['orange']))).toEqual({
      kind: 'rejected',
      reason: 'already_used',
    }));
  it('rejects unknown words', () =>
    expect(check('anxyz')).toEqual({ kind: 'rejected', reason: 'unknown_word' }));
  it.each([null, {}, true, 'a'.repeat(129), 'banane manteau', '42an', 'an-abc', 'an😀'])(
    'rejects invalid raw input %s',
    (v) => expect(check(v)).toEqual({ kind: 'rejected', reason: 'invalid_format' }),
  );
});
