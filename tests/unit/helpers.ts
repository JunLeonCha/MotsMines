import { Game } from '../../apps/game-server/src/domain/game.js';
import type { Challenge, Clock, Lexicon } from '../../apps/game-server/src/domain/ports.js';
export class FakeClock implements Clock {
  mono = 0;
  wall = 1_800_000_000_000;
  monotonic(): number {
    return this.mono;
  }
  epoch(): number {
    return this.wall;
  }
  advance(ms: number): void {
    this.mono += ms;
    this.wall += ms;
  }
}
export class FakeLexicon implements Lexicon {
  version = 'fixture-v1';
  exhausted = false;
  has(word: string): boolean {
    return ['orange', 'ordinateur', 'banane', 'manteau', 'bananier', 'manger'].includes(word);
  }
  challenge(_used: ReadonlySet<string>, recent: readonly string[]): Challenge | null {
    const fragment = ['an', 'or', 'ma', 'en'].find((f) => !recent.includes(f)) ?? 'an';
    const traps: Record<string, string[]> = {
      an: ['banane', 'manteau', 'banque', 'branche', 'changer', 'chanson', 'champagne', 'grand'],
      or: ['orage', 'ordre', 'corde', 'corps', 'porte', 'sortie', 'forme', 'fort'],
      ma: ['maison', 'matin', 'maman', 'manteau', 'malade', 'marcher', 'marron', 'machine'],
      en: ['enfant', 'entree', 'ensemble', 'entendre', 'envoyer', 'vent', 'pendant', 'genou'],
    };
    return this.exhausted ? null : { fragment, traps: traps[fragment]! };
  }
}
export function fixture(count = 2, lives = 2) {
  const clock = new FakeClock(),
    lexicon = new FakeLexicon(),
    game = new Game('ABC234', clock, lexicon, { next: () => 0 });
  for (let i = 0; i < count; i++) game.join('p' + i, { nickname: 'Joueur ' + i, avatar: i % 8 });
  game.configure('p0', { lives });
  const start = () => {
    for (let i = 0; i < count; i++) game.ready('p' + i, true);
    game.start('p0');
    clock.advance(3000);
    game.tick();
  };
  return { clock, lexicon, game, start };
}
