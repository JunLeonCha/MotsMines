import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Challenge, Lexicon, Random } from '../application/ports.js';
import { SECRET_TRAP_COUNT, MIN_REMAINING_ANSWERS } from '../../../../packages/shared/src/index.js';

export interface LexiconData {
  version: string;
  words: string[];
  common: string[];
  fragments: string[];
}
export class IndexedLexicon implements Lexicon {
  readonly version: string;
  private words: Set<string>;
  private index = new Map<string, string[]>();
  private common: Set<string>;
  constructor(data: LexiconData) {
    this.version = data.version;
    this.words = new Set(data.words);
    this.common = new Set(data.common);
    for (const f of data.fragments)
      this.index.set(
        f,
        data.words.filter((w) => w.includes(f)),
      );
  }
  has(word: string): boolean {
    return this.words.has(word);
  }
  challenge(
    used: ReadonlySet<string>,
    recent: readonly string[],
    random: Random,
  ): Challenge | null {
    const eligible: { fragment: string; traps: string[] }[] = [];
    for (const [fragment, words] of this.index) {
      // An immediate repeat is forbidden, even when the corpus is nearly spent.
      if (fragment === recent.at(-1)) continue;
      const available = words.filter((w) => !used.has(w));
      const traps = available.filter((w) => this.common.has(w));
      if (
        available.length >= MIN_REMAINING_ANSWERS + SECRET_TRAP_COUNT &&
        traps.length >= SECRET_TRAP_COUNT
      )
        eligible.push({ fragment, traps });
    }
    const fresh = eligible.filter((c) => !recent.includes(c.fragment));
    const pool = fresh.length ? fresh : eligible;
    if (!pool.length) return null;
    // 2-letter fragments carry twice the weight of 3-letter fragments.
    const weighted = pool.flatMap((c) => (c.fragment.length === 2 ? [c, c] : [c]));
    const choice = weighted[Math.floor(random.next() * weighted.length)]!;
    // Partial Fisher–Yates: uniform selection of eight distinct, unused traps.
    const shuffled = [...choice.traps];
    for (let i = 0; i < SECRET_TRAP_COUNT; i++) {
      const other = i + Math.floor(random.next() * (shuffled.length - i));
      [shuffled[i], shuffled[other]] = [shuffled[other]!, shuffled[i]!];
    }
    return { fragment: choice.fragment, traps: shuffled.slice(0, SECRET_TRAP_COUNT) };
  }
}
export function loadLexicon(): IndexedLexicon {
  const base = new URL('../../../../data/generated/', import.meta.url);
  const raw = readFileSync(new URL('lexicon-v1.json', base));
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', base), 'utf8')) as {
    sha256: string;
  };
  if (createHash('sha256').update(raw).digest('hex') !== manifest.sha256)
    throw new Error('Lexicon checksum mismatch');
  return new IndexedLexicon(JSON.parse(raw.toString()) as LexiconData);
}
