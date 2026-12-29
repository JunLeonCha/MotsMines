export interface Clock {
  monotonic(): number;
  epoch(): number;
}
export interface Random {
  next(): number;
}
export interface Challenge {
  fragment: string;
  traps: readonly string[];
}
export interface Lexicon {
  readonly version: string;
  has(word: string): boolean;
  challenge(used: ReadonlySet<string>, recent: readonly string[], random: Random): Challenge | null;
}
