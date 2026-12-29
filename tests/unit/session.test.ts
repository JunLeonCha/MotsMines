import { it, expect } from 'vitest';
import { fixture } from './helpers.js';
import { GameSession } from '../../apps/game-server/src/application/game-session.js';
it('routes commands only with the trusted connection identity', () => {
  const { game, clock } = fixture();
  const s = new GameSession(game, clock);
  expect(() =>
    s.command('p1', 'lobby:configure', { playerId: 'p0', lives: 1, seconds: 8 }),
  ).toThrow();
  s.command('p0', 'lobby:configure', { lives: 1 });
  s.command('p0', 'lobby:ready', { ready: true });
  s.command('p1', 'lobby:ready', { ready: true });
  s.command('p0', 'game:start', {});
  clock.advance(3000);
  game.tick();
  s.command('p0', 'turn:submit', { turnId: 1, word: 'banane' });
  expect(game.snapshot().phase).toBe('finished');
  clock.advance(1000);
  s.command('p0', 'lobby:ready', { ready: true });
  s.command('p1', 'lobby:ready', { ready: true });
  s.command('p0', 'game:rematch', {});
  expect(game.snapshot().phase).toBe('countdown');
});
it('limits controls independently, resets windows and frees sessions', () => {
  const { game, clock } = fixture();
  const s = new GameSession(game, clock);
  for (let i = 0; i < 20; i++) expect(s.command('p0', 'state:request', null)).toEqual({});
  expect(s.command('p0', 'state:request', {})).toEqual({ rejected: 'rate_limited' });
  clock.advance(1000);
  expect(s.command('p0', 'state:request', {})).toEqual({});
  s.forget('p0');
  expect(s.command('p0', 'state:request', {})).toEqual({});
});
it('limits word submissions to five per second without blocking lobby controls', () => {
  const { game, clock, start } = fixture();
  start();
  const s = new GameSession(game, clock);
  for (let i = 0; i < 5; i++)
    expect(s.command('p1', 'turn:submit', { turnId: 1, word: 'orange' })).toEqual({
      rejected: 'not_your_turn',
    });
  expect(s.command('p1', 'turn:submit', {})).toEqual({ rejected: 'rate_limited' });
  expect(s.command('p1', 'state:request', {})).toEqual({});
  s.forget('p1');
  expect(s.command('p1', 'turn:submit', {})).toEqual({ rejected: 'stale_turn' });
});
it('rejects malformed and unknown commands and handles a host kick', () => {
  const { game, clock } = fixture();
  const s = new GameSession(game, clock);
  expect(() => s.command('p0', 'xxx', null)).toThrow();
  expect(() => s.command('p0', 'lobby:kick', {})).toThrow();
  expect(s.command('p0', 'lobby:kick', { id: 'p1' })).toEqual({ kickId: 'p1' });
});
it('returns explicit rejections without resolving a turn', () => {
  const { game, clock, start } = fixture();
  start();
  const s = new GameSession(game, clock);
  expect(s.command('p1', 'turn:submit', { turnId: 1, word: 'orange' })).toEqual({
    rejected: 'not_your_turn',
  });
});
