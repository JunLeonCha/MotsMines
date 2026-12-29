import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  IndexedLexicon,
  loadLexicon,
  type LexiconData,
} from '../../apps/game-server/src/infrastructure/lexicon.js';
import { SeededRandom } from '../../apps/game-server/src/infrastructure/random.js';
const data = JSON.parse(
  readFileSync(new URL('../../data/generated/lexicon-v1.json', import.meta.url), 'utf8'),
) as LexiconData;
it('loads a pinned, hashed offline dictionary with familiar French forms', () => {
  const lexicon = loadLexicon();
  for (const word of [
    'orange',
    'banane',
    'manteau',
    'ete',
    'ecole',
    'oeuvre',
    'mangeons',
    'chats',
    'bananier',
  ])
    expect(lexicon.has(word), word).toBe(true);
  expect(lexicon.has('anxyz')).toBe(false);
});
it('checks all fragments for eight admitted common traps and twenty alternatives', () => {
  const lexicon = loadLexicon();
  for (const fragment of data.fragments) {
    const matching = data.words.filter((w) => w.includes(fragment));
    const sub = new IndexedLexicon({ ...data, words: matching, fragments: [fragment] });
    const challenge = sub.challenge(new Set(), [], new SeededRandom(42))!;
    expect(challenge.fragment).toBe(fragment);
    expect(challenge.traps).toHaveLength(8);
    expect(new Set(challenge.traps).size).toBe(8);
    for (const w of challenge.traps) {
      expect(w).toContain(fragment);
      expect(lexicon.has(w)).toBe(true);
      expect(data.common).toContain(w);
    }
    expect(matching.filter((w) => !challenge.traps.includes(w)).length).toBeGreaterThanOrEqual(20);
  }
}, 15_000); // Full 412k-word corpus scan; allow parallel build/CI contention.
it('excludes used words, avoids recent fragments and handles depletion fairly', () => {
  const lexicon = loadLexicon();
  const used = new Set(data.words.filter((w) => w.includes('an')));
  for (let i = 0; i < 10; i++) {
    const c = lexicon.challenge(used, ['ar', 'en', 'er'], new SeededRandom(i + 1))!;
    expect(['an', 'ar', 'en', 'er']).not.toContain(c.fragment);
    expect(c.traps.some((w) => used.has(w))).toBe(false);
  }
  expect(lexicon.challenge(new Set(data.words), [], new SeededRandom(1))).toBeNull();
}, 15_000);
it('never repeats the previous fragment, even if it must finish the match', () => {
  const lexicon = new IndexedLexicon({ ...data, fragments: ['an'] });
  expect(lexicon.challenge(new Set(), ['an'], new SeededRandom(1))).toBeNull();
});
it('may reuse an older fragment but never the immediately previous one', () => {
  const lexicon = new IndexedLexicon({ ...data, fragments: ['an', 'or'] });
  expect(lexicon.challenge(new Set(), ['an', 'or'], new SeededRandom(1))?.fragment).toBe('an');
});
it('re-draws eight distinct traps randomly without selecting submitted words', () => {
  const lexicon = new IndexedLexicon({ ...data, fragments: ['an'] });
  const used = new Set(['banane', 'manteau', 'orange']);
  const a = lexicon.challenge(used, [], new SeededRandom(41))!,
    b = lexicon.challenge(used, [], new SeededRandom(42))!;
  expect(new Set(a.traps).size).toBe(8);
  expect(a.traps.every((w) => !used.has(w))).toBe(true);
  expect([...a.traps].sort()).not.toEqual([...b.traps].sort());
});
it('produces reproducible pseudo-random selections, including a zero seed', () => {
  const a = new SeededRandom(12),
    b = new SeededRandom(12),
    z = new SeededRandom(0);
  for (let i = 0; i < 100; i++) {
    expect(a.next()).toBe(b.next());
    const v = z.next();
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
  }
});
it('matches the published checksum and excludes configured vulgar forms', () => {
  const raw = readFileSync(new URL('../../data/generated/lexicon-v1.json', import.meta.url));
  const manifest = JSON.parse(
    readFileSync(new URL('../../data/generated/manifest.json', import.meta.url), 'utf8'),
  ) as { sha256: string };
  expect(createHash('sha256').update(raw).digest('hex')).toBe(manifest.sha256);
  const lexicon = loadLexicon();
  for (const word of ['connard', 'salope', 'nazi']) expect(lexicon.has(word)).toBe(false);
});
it('requires eight unused traps plus twenty alternatives at the exact boundary', () => {
  const common = data.common.filter((w) => w.includes('an')).slice(0, 8);
  const alternatives = data.words
    .filter((w) => w.includes('an') && !common.includes(w))
    .slice(0, 20);
  const lexicon = new IndexedLexicon({
    ...data,
    words: [...common, ...alternatives],
    common,
    fragments: ['an'],
  });
  expect(lexicon.challenge(new Set(), [], new SeededRandom(2))?.traps).toHaveLength(8);
  expect(lexicon.challenge(new Set([alternatives[0]!]), [], new SeededRandom(2))).toBeNull();
  expect(lexicon.challenge(new Set([common[0]!]), [], new SeededRandom(2))).toBeNull();
});
