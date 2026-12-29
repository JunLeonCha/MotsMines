import { describe, it, expect } from 'vitest';
import { fixture } from './helpers.js';
describe('Game aggregate — lobby and authority', () => {
  it('elects the first host and defends snapshots', () => {
    const { game } = fixture();
    const state = game.snapshot();
    state.players[0]!.lives = 999;
    expect(game.snapshot().players[0]!.lives).toBe(2);
    expect(state.hostId).toBe('p0');
  });
  it('requires a host, two connected ready players and a valid phase', () => {
    const { game } = fixture();
    expect(() => game.start('p1')).toThrow();
    expect(() => game.start('p0')).toThrow(/prêt/);
    game.leave('p1');
    expect(() => game.start('p0')).toThrow(/deux/);
  });
  it('validates join options and duplicates', () => {
    const { game } = fixture();
    expect(() => game.join('p0', { nickname: 'Autre', avatar: 1 })).toThrow();
    expect(() => game.join('bad', { nickname: '<x>', avatar: 0 })).toThrow();
    expect(() => game.join('bad', { nickname: 'Valide', avatar: 8 })).toThrow();
  });
  it('caps total room participants at ten', () => {
    const { game } = fixture(10);
    expect(() => game.join('extra', { nickname: 'Extra', avatar: 0 })).toThrow(/complet/);
  });
  it.each([
    { lives: 0, seconds: 12 },
    { lives: 4, seconds: 12 },
    { lives: 2, seconds: 7 },
    { lives: 2, seconds: 21 },
    { lives: 2.5, seconds: 12 },
    { lives: 2, seconds: 8.5 },
  ])('validates settings %j', (settings) =>
    expect(() => fixture().game.configure('p0', settings)).toThrow(),
  );
  it('protects settings and kicks from guests', () => {
    const { game } = fixture();
    expect(() => game.configure('p1', { lives: 1 })).toThrow();
    expect(() => game.kick('p1', 'p0')).toThrow();
    expect(() => game.kick('p0', 'p0')).toThrow();
    expect(() => game.kick('p0', 'missing')).toThrow();
    game.kick('p0', 'p1');
    expect(game.snapshot().players).toHaveLength(1);
  });
  it('transfers host to the oldest connected player', () => {
    const { game } = fixture(3);
    game.disconnect('p0');
    expect(game.snapshot().hostId).toBe('p1');
    game.reconnect('p0');
    expect(game.snapshot().hostId).toBe('p1');
    game.leave('p1');
    expect(game.snapshot().hostId).toBe('p0');
  });
  it('recovers host when the last disconnected player comes back', () => {
    const { game } = fixture(1);
    game.disconnect('p0');
    expect(game.snapshot().hostId).toBe('');
    game.reconnect('p0');
    expect(game.snapshot().hostId).toBe('p0');
  });
  it('validates readiness and membership', () => {
    const { game } = fixture();
    expect(() => game.ready('p0', 'yes' as unknown as boolean)).toThrow();
    expect(() => game.ready('ghost', true)).toThrow();
  });
  it('locks all lobby mutations during a match', () => {
    const { game, start } = fixture();
    start();
    expect(() => game.configure('p0', { lives: 1 })).toThrow();
    expect(() => game.ready('p0', true)).toThrow();
    expect(() => game.start('p0')).toThrow();
    expect(() => game.start('p0', true)).toThrow();
    expect(() => game.kick('p0', 'p1')).toThrow();
  });
});
describe('Game aggregate — authoritative turns', () => {
  it('blocks proposals room-wide even after a failed fragment or unknown word, and never extends the clock', () => {
    const { game, clock, start } = fixture();
    start();
    const deadline = game.snapshot().bomb!.deadline;
    expect(game.submit('p0', 1, 'POMME')).toMatchObject({ reason: 'missing_fragment' });
    expect(game.submit('p0', 1, 'pômme')).toMatchObject({ reason: 'already_used' });
    expect(game.submit('p0', 1, 'anxyz')).toMatchObject({ reason: 'unknown_word' });
    expect(game.submit('p0', 1, 'ANXYZ')).toMatchObject({ reason: 'already_used' });
    expect(game.snapshot().bomb!.deadline).toBe(deadline);
    game.submit('p0', 1, 'orange');
    clock.advance(600);
    game.tick();
    expect(game.submit('p1', 2, 'pomme')).toMatchObject({ reason: 'already_used' });
    expect(game.submit('p1', 2, 'ORÂNGE')).toMatchObject({ reason: 'already_used' });
  });
  it('does not spend a word sent by an unauthorized player or a stale turn', () => {
    const { game, start } = fixture();
    start();
    game.submit('p1', 1, 'orange');
    game.submit('p0', 99, 'orange');
    expect(game.submit('p0', 1, 'orange')).toEqual({ kind: 'resolved' });
    expect(game.snapshot().latestResult?.outcome).toBe('accepted');
  });
  it('makes a trapped proposal unavailable on later turns', () => {
    const { game, clock, start } = fixture();
    start();
    game.submit('p0', 1, 'banane');
    clock.advance(1600);
    game.tick();
    expect(game.submit('p1', 2, 'BÂNANE')).toMatchObject({ reason: 'already_used' });
    game.submit('p1', 2, 'orage');
    clock.advance(1600);
    game.tick();
    expect(game.snapshot().turn?.fragment).toBe('ma');
  });
  it('allows the same word again only after a rematch resets all proposals', () => {
    const { game, clock, start } = fixture(2, 1);
    start();
    game.submit('p0', 1, 'orange');
    clock.advance(600);
    game.tick();
    game.submit('p1', 2, 'orage');
    expect(game.snapshot().phase).toBe('finished');
    game.ready('p0', true);
    game.ready('p1', true);
    game.start('p0', true);
    clock.advance(3000);
    game.tick();
    const turn = game.snapshot().turn!;
    expect(game.submit('p0', turn.id, 'ORÂNGE')).toEqual({ kind: 'resolved' });
    expect(game.snapshot().latestResult?.outcome).toBe('accepted');
  });
  it('keeps both traps out of every public snapshot, including explosion results', () => {
    const { game, start } = fixture();
    start();
    expect(game.snapshot().turn).not.toHaveProperty('traps');
    expect(JSON.stringify(game.snapshot())).not.toMatch(/banane|manteau/);
    game.submit('p0', 1, 'banane');
    expect(game.snapshot().latestResult).not.toHaveProperty('word');
    expect(JSON.stringify(game.snapshot())).not.toMatch(/banane|manteau/);
  });
  it('counts down before starting a turn', () => {
    const { game, clock } = fixture();
    game.ready('p0', true);
    game.ready('p1', true);
    game.start('p0');
    expect(game.snapshot().phase).toBe('countdown');
    clock.advance(2999);
    expect(game.tick()).toBe(false);
    clock.advance(1);
    game.tick();
    expect(game.snapshot().turn?.id).toBe(1);
  });
  it('accepts a word and advances to the next survivor', () => {
    const { game, clock, start } = fixture();
    start();
    expect(game.submit('p0', 1, 'orange').kind).toBe('resolved');
    expect(game.snapshot().players[0]!.score).toBe(1);
    clock.advance(600);
    game.tick();
    expect(game.snapshot().turn?.playerId).toBe('p1');
    expect(game.submit('p1', 2, 'ORÂNGE')).toEqual({ kind: 'rejected', reason: 'already_used' });
  });
  it('does not extend or close the turn after invalid input', () => {
    const { game, start } = fixture();
    start();
    const deadline = game.snapshot().bomb!.deadline;
    expect(game.submit('p0', 1, 'pomme')).toEqual({ kind: 'rejected', reason: 'missing_fragment' });
    expect(game.snapshot().phase).toBe('playing');
    expect(game.snapshot().bomb!.deadline).toBe(deadline);
  });
  it('explodes once for an exact trap and ignores duplicate messages', () => {
    const { game, start } = fixture();
    start();
    game.submit('p0', 1, 'BANANE');
    game.submit('p0', 1, 'BANANE');
    game.tick();
    expect(game.snapshot().players[0]).toMatchObject({ lives: 1, explosions: 1 });
  });
  it('rejects stale turns, nonmembers and attempts out of turn', () => {
    const { game, start } = fixture();
    start();
    expect(game.submit('p1', 1, 'orange')).toMatchObject({ reason: 'not_your_turn' });
    expect(game.submit('p0', 99, 'orange')).toMatchObject({ reason: 'stale_turn' });
    expect(() => game.submit('ghost', 1, 'orange')).toThrow();
  });
  it('rejects before countdown has finished', () => {
    const { game } = fixture();
    expect(game.submit('p0', 1, 'orange')).toMatchObject({ reason: 'stale_turn' });
  });
  it('timeout wins at the exact deadline, even for a valid word', () => {
    const { game, clock, start } = fixture();
    start();
    clock.advance(12000);
    game.submit('p0', 1, 'orange');
    game.tick();
    expect(game.snapshot().latestResult?.outcome).toBe('timeout');
    expect(game.snapshot().players[0]).toMatchObject({ lives: 1, score: 0, explosions: 1 });
  });
  it('accepts one millisecond before the deadline, and the old timer is harmless', () => {
    const { game, clock, start } = fixture();
    start();
    clock.advance(11999);
    game.submit('p0', 1, 'orange');
    clock.advance(1);
    game.tick();
    expect(game.snapshot().latestResult?.outcome).toBe('accepted');
    expect(game.snapshot().players[0]!.lives).toBe(2);
  });
  it('timer before a submission resolves only once', () => {
    const { game, clock, start } = fixture();
    start();
    clock.advance(12000);
    game.tick();
    game.submit('p0', 1, 'orange');
    expect(game.snapshot().players[0]!.explosions).toBe(1);
  });
  it('does not use wall-clock adjustments for deadlines', () => {
    const { game, clock, start } = fixture();
    start();
    clock.wall += 86400000;
    expect(game.tick()).toBe(false);
    game.submit('p0', 1, 'orange');
    expect(game.snapshot().latestResult?.outcome).toBe('accepted');
  });
  it('eliminates players, finishes with one winner, and resets for rematch', () => {
    const { game, clock, start } = fixture(2, 1);
    start();
    game.submit('p0', 1, 'banane');
    expect(game.snapshot()).toMatchObject({
      phase: 'finished',
      winnerId: 'p1',
      finishReason: 'last_survivor',
    });
    expect(game.snapshot().players[0]!.spectator).toBe(true);
    game.ready('p0', true);
    game.ready('p1', true);
    game.start('p0', true);
    clock.advance(3000);
    game.tick();
    expect(game.snapshot().turn!.id).toBe(2);
    expect(game.snapshot().players[0]).toMatchObject({
      lives: 1,
      score: 0,
      explosions: 0,
      spectator: false,
    });
  });
  it('skips eliminated players and wraps around the order', () => {
    const { game, clock, start } = fixture(3, 1);
    start();
    game.submit('p0', 1, 'banane');
    clock.advance(1600);
    game.tick();
    expect(game.snapshot().turn!.playerId).toBe('p1');
    game.submit('p1', 2, 'orange');
    clock.advance(600);
    game.tick();
    expect(game.snapshot().turn!.playerId).toBe('p2');
    game.submit('p2', 3, 'manger');
    clock.advance(600);
    game.tick();
    expect(game.snapshot().turn!.playerId).toBe('p1');
  });
  it('ends gracefully when no fair challenge remains', () => {
    const { game, lexicon, start } = fixture();
    lexicon.exhausted = true;
    start();
    expect(game.snapshot()).toMatchObject({
      phase: 'finished',
      winnerId: null,
      finishReason: 'lexicon_exhausted',
    });
    expect(game.snapshot().players[0]!.lives).toBe(2);
  });
  it('a disconnection does not pause or renew the deadline', () => {
    const { game, clock, start } = fixture();
    start();
    const deadline = game.snapshot().bomb!.deadline;
    clock.advance(5000);
    game.disconnect('p0');
    clock.advance(1000);
    game.reconnect('p0');
    expect(game.snapshot().bomb!.deadline).toBe(deadline);
    clock.advance(6000);
    game.tick();
    expect(game.snapshot().players[0]!.lives).toBe(1);
  });
  it('late arrivals spectate until the next match', () => {
    const { game, start } = fixture();
    start();
    game.join('late', { nickname: 'Retard', avatar: 3 });
    expect(game.snapshot().players[2]).toMatchObject({ spectator: true, lives: 0 });
  });
  it('a final departure by the active player gives an abandonment outcome', () => {
    const { game, start } = fixture(3);
    start();
    game.leave('p0');
    expect(game.snapshot().latestResult?.outcome).toBe('abandoned');
    expect(game.snapshot().players[0]!.lives).toBe(0);
    expect(game.snapshot().hostId).toBe('p1');
    game.leave('missing');
  });
  it('a nonactive departure may finish the game', () => {
    const { game, start } = fixture();
    start();
    game.leave('p1');
    expect(game.snapshot().winnerId).toBe('p0');
  });
  it('preserves the final ranking when a winner leaves and clears departed players on rematch', () => {
    const { game, clock, start } = fixture(3, 1);
    start();
    game.leave('p1');
    game.submit('p0', 1, 'banane');
    expect(game.snapshot().winnerId).toBe('p2');
    game.leave('p2');
    expect(game.snapshot().players.find((p) => p.id === 'p2')?.nickname).toBe('Joueur 2');
    game.join('new', { nickname: 'Nouveau', avatar: 0 });
    game.ready('p0', true);
    game.ready('new', true);
    game.start('p0', true);
    clock.advance(3000);
    game.tick();
    expect(game.snapshot().players.map((p) => p.id)).toEqual(['p0', 'new']);
  });
  it('a match with no remaining participants has no winner', () => {
    const { game } = fixture();
    game.ready('p0', true);
    game.ready('p1', true);
    game.start('p0');
    game.leave('p0');
    game.leave('p1');
    expect(game.snapshot().players.every((p) => !p.connected)).toBe(true);
  });
});
