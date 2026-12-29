import { describe, it, expect } from 'vitest';
import { fixture } from './helpers.js';

describe('one global clock per bomb', () => {
  it('starts at twelve seconds and adds three to the existing deadline after each valid word', () => {
    const { game, clock, start } = fixture();
    start();
    const initial = game.snapshot().bomb!;
    expect(initial).toEqual({ number: 1, deadline: clock.epoch() + 12_000 });
    expect(game.snapshot().turn).not.toHaveProperty('deadline');
    clock.advance(10_000);
    game.submit('p0', 1, 'orange');
    expect(game.snapshot().bomb!.deadline).toBe(initial.deadline + 3000);
    clock.advance(600);
    game.tick();
    expect(game.snapshot().turn!.playerId).toBe('p1');
    expect(game.snapshot().bomb!.number).toBe(1);
    expect(game.snapshot().bomb!.deadline - clock.epoch()).toBe(4400);
    clock.advance(2000);
    game.submit('p1', 2, 'ordinateur');
    expect(game.snapshot().latestResult?.outcome).toBe('accepted');
    expect(game.snapshot().bomb!.deadline).toBe(initial.deadline + 6000);
    clock.advance(600);
    game.tick();
    expect(game.snapshot().bomb!.deadline - clock.epoch()).toBe(4800);
  });
  it('can exceed twelve seconds and still consumes time during the passing animation', () => {
    const { game, clock, start } = fixture();
    start();
    const deadline = game.snapshot().bomb!.deadline;
    game.submit('p0', 1, 'orange');
    expect(game.snapshot().bomb!.deadline - clock.epoch()).toBe(15_000);
    clock.advance(600);
    game.tick();
    expect(game.snapshot().bomb!.deadline).toBe(deadline + 3000);
    expect(game.snapshot().bomb!.deadline - clock.epoch()).toBe(14_400);
  });
  it('does not grant time for invalid answers, duplicate attempts or reconnects', () => {
    const { game, clock, start } = fixture();
    start();
    const deadline = game.snapshot().bomb!.deadline;
    game.submit('p0', 1, 'anxyz');
    game.submit('p0', 1, 'pomme');
    game.submit('p1', 1, 'orange');
    expect(game.snapshot().bomb!.deadline).toBe(deadline);
    game.submit('p0', 1, 'orange');
    clock.advance(600);
    game.tick();
    const extended = game.snapshot().bomb!.deadline;
    game.submit('p1', 2, 'ORÂNGE');
    game.disconnect('p1');
    clock.advance(1000);
    game.reconnect('p1');
    expect(game.snapshot().bomb!.deadline).toBe(extended);
  });
  it.each(['trap', 'timeout'])('creates a fresh twelve-second bomb only after %s', (cause) => {
    const { game, clock, start } = fixture();
    start();
    if (cause === 'trap') game.submit('p0', 1, 'banane');
    else {
      clock.advance(12_000);
      game.tick();
    }
    expect(game.snapshot().players[0]!.lives).toBe(1);
    expect(game.snapshot().bomb!.number).toBe(1);
    clock.advance(1600);
    game.tick();
    expect(game.snapshot().bomb).toEqual({ number: 2, deadline: clock.epoch() + 12_000 });
    const deadline = game.snapshot().bomb!.deadline;
    game.tick();
    expect(game.snapshot().bomb!.deadline).toBe(deadline);
  });
  it('passes the same clock on abandonment without granting a new budget', () => {
    const { game, clock, start } = fixture(3);
    start();
    const deadline = game.snapshot().bomb!.deadline;
    clock.advance(5000);
    game.leave('p0');
    clock.advance(1600);
    game.tick();
    expect(game.snapshot().bomb).toEqual({ number: 1, deadline });
    expect(game.snapshot().turn!.playerId).toBe('p1');
  });
  it('rejects obsolete time settings even from the host', () => {
    const { game } = fixture();
    const oldSettings = { lives: 2, seconds: 12 };
    expect(() => game.configure('p0', oldSettings)).toThrow(/global/);
    expect(game.snapshot().settings).toEqual({ lives: 2 });
  });
  it('resolves a delayed pass against the global expiry instead of resetting to twelve seconds', () => {
    const { game, clock, start } = fixture();
    start();
    clock.advance(11_999);
    game.submit('p0', 1, 'orange');
    clock.advance(3100);
    game.tick();
    expect(game.snapshot().latestResult?.outcome).toBe('timeout');
    expect(game.snapshot().latestResult?.playerId).toBe('p1');
    expect(game.snapshot().players[1]!.lives).toBe(1);
  });
});
