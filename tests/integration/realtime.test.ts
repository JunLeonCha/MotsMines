import { beforeAll, afterAll, afterEach, describe, it, expect } from 'vitest';
import { Client, Room } from '@colyseus/sdk';
import { createGameServer } from '../../apps/game-server/src/infrastructure/server.js';
import type { GameView } from '../../packages/shared/src/index.js';
import { GameRoom } from '../../apps/game-server/src/infrastructure/game-room.js';
import { loadLexicon } from '../../apps/game-server/src/infrastructure/lexicon.js';
import { FakeLexicon } from '../unit/helpers.js';
const source = loadLexicon();
// Deterministic server-only fixture. No debug endpoint or client option reveals traps.
class TestRoom extends GameRoom {
  private fixture = new FakeLexicon();
  protected override readonly lexicon = {
    version: source.version,
    has: (word: string) => source.has(word),
    challenge: (used: ReadonlySet<string>, recent: readonly string[]) =>
      this.fixture.challenge(used, recent),
  };
}
const server = createGameServer(['http://localhost:4200'], TestRoom);
const client = new Client('http://127.0.0.1:2568');
const rooms: Room[] = [];
const latest = new Map<Room, GameView>();
function track(room: Room): Room {
  rooms.push(room);
  room.onMessage<GameView>('game:state', (s) => {
    expect(s.turn ?? {}).not.toHaveProperty('traps');
    expect(JSON.stringify(s)).not.toContain('"banane"');
    expect(JSON.stringify(s)).not.toContain('"manteau"');
    latest.set(room, s);
  });
  room.onMessage('turn:rejected', () => {});
  room.onMessage('command:error', () => {});
  room.send('state:request');
  return room;
}
async function state(
  room: Room,
  predicate: (s: GameView) => boolean = () => true,
): Promise<GameView> {
  if (latest.has(room) && predicate(latest.get(room)!)) return latest.get(room)!;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      off();
      reject(new Error('State timed out: ' + JSON.stringify(latest.get(room))));
    }, 20000);
    const off = room.onMessage<GameView>('game:state', (s) => {
      if (predicate(s)) {
        clearTimeout(timeout);
        off();
        resolve(s);
      }
    });
  });
}
const create = async () =>
  track(await client.create('mots_mines', { nickname: 'Alice', avatar: 1 }));
const join = async (code: string, nickname = 'Basile') =>
  track(await client.joinById(code, { nickname, avatar: 2 }));
async function start(a: Room, b: Room, lives = 2) {
  await state(a, (s) => s.players.length === 2);
  a.send('lobby:configure', { lives });
  a.send('lobby:ready', { ready: true });
  b.send('lobby:ready', { ready: true });
  await state(a, (s) => s.players.every((p) => p.ready));
  a.send('game:start');
  return state(a, (s) => s.phase === 'playing');
}
beforeAll(async () => {
  await server.listen(2568, '127.0.0.1');
});
afterEach(async () => {
  await Promise.all(rooms.splice(0).map((r) => r.leave().catch(() => {})));
  latest.clear();
});
afterAll(async () => {
  await server.gracefullyShutdown(false);
});
describe('Real Colyseus transport', () => {
  it('creates private rooms, accepts by code, rejects a forged host, validates and resolves a trap, rematches', async () => {
    const a = await create(),
      b = await join(a.roomId);
    const denied = new Promise<{ message: string }>((resolve) =>
      b.onMessage('command:error', resolve),
    );
    b.send('lobby:configure', { lives: 3, seconds: 20, playerId: a.sessionId });
    expect((await denied).message).toContain('hôte');
    const playing = await start(a, b, 1);
    const t = playing.turn!;
    expect(t.playerId).toBe(a.sessionId);
    const rejection = new Promise<{ reason: string }>((resolve) =>
      b.onMessage('turn:rejected', resolve),
    );
    b.send('turn:submit', { turnId: t.id, word: 'banane' });
    expect((await rejection).reason).toBe('not_your_turn');
    a.send('turn:submit', { turnId: t.id, word: 'orange' });
    await state(b, (s) => s.phase === 'playing' && s.turn!.id > t.id);
    const second = latest.get(b)!.turn!;
    expect(second.fragment).not.toBe(t.fragment);
    const duplicate = new Promise<{ reason: string }>((resolve) =>
      b.onMessage('turn:rejected', resolve),
    );
    b.send('turn:submit', { turnId: second.id, word: 'ORÂNGE' });
    expect((await duplicate).reason).toBe('already_used');
    b.send('turn:submit', { turnId: second.id, word: 'orage' });
    const finished = await state(a, (s) => s.phase === 'finished');
    expect(finished.winnerId).toBe(a.sessionId);
    expect(finished.players.find((p) => p.id === a.sessionId)!.score).toBe(1);
    a.send('lobby:ready', { ready: true });
    b.send('lobby:ready', { ready: true });
    await state(a, (s) => s.players.every((p) => p.ready));
    a.send('game:rematch');
    const rematch = await state(b, (s) => s.phase === 'playing' && s.turn!.id > second.id);
    expect(rematch.acceptedCount).toBe(0);
    expect(rematch.players.every((p) => p.lives === 1)).toBe(true);
  });
  it('reconnects the same identity without resetting the turn deadline or lives', async () => {
    const a = await create(),
      b = await join(a.roomId);
    const playing = await start(a, b);
    a.send('turn:submit', { turnId: playing.turn!.id, word: 'orange' });
    const passed = await state(b, (s) => s.phase === 'playing' && s.turn!.id > playing.turn!.id);
    expect(passed.bomb!.deadline).toBe(playing.bomb!.deadline + 3000);
    const token = b.reconnectionToken,
      id = b.sessionId;
    b.reconnection.enabled = false;
    b.connection.close();
    await state(a, (s) => s.players.some((p) => p.id === id && !p.connected));
    const restored = track(await client.reconnect(token));
    const s = await state(restored, (s) => s.players.some((p) => p.id === id && p.connected));
    expect(restored.sessionId).toBe(id);
    expect(s.bomb!.deadline).toBe(passed.bomb!.deadline);
    expect(s.players.find((p) => p.id === id)!.lives).toBe(2);
  });
  it('keeps the clock running and resolves a timeout exactly once', async () => {
    const a = await create(),
      b = await join(a.roomId);
    const playing = await start(a, b, 1);
    const s = await state(b, (s) => s.phase === 'finished');
    expect(s.latestResult?.outcome).toBe('timeout');
    expect(s.players.find((p) => p.id === a.sessionId)).toMatchObject({ lives: 0, explosions: 1 });
    a.send('turn:submit', { turnId: playing.turn!.id, word: 'banane' });
    const rejected = new Promise<{ reason: string }>((resolve) =>
      a.onMessage('turn:rejected', resolve),
    );
    a.send('turn:submit', { turnId: playing.turn!.id, word: 'orange' });
    expect((await rejected).reason).toBe('stale_turn');
  });
  it('admits midgame joins as spectators and transfers host after an explicit exit', async () => {
    const a = await create(),
      b = await join(a.roomId);
    await start(a, b);
    const c = await join(a.roomId, 'Chloé');
    expect((await state(c)).players.find((p) => p.id === c.sessionId)).toMatchObject({
      spectator: true,
      lives: 0,
    });
    await a.leave();
    expect((await state(b, (s) => s.hostId === b.sessionId)).winnerId).toBe(b.sessionId);
  });
  it('rejects malformed identities, unknown codes and untrusted origins', async () => {
    await expect(
      client.create('mots_mines', { nickname: '<script>', avatar: 0 }),
    ).rejects.toThrow();
    await expect(client.joinById('ZZZZZZ', { nickname: 'Alice', avatar: 0 })).rejects.toThrow();
    const response = await fetch('http://127.0.0.1:2568/health', {
      headers: { origin: 'https://untrusted.example' },
    });
    expect(response.status).toBe(403);
    const health = await fetch('http://127.0.0.1:2568/health');
    expect(await health.json()).toEqual({ status: 'ok' });
  });
  it('lets the host expel a guest in the lobby', async () => {
    const a = await create(),
      b = await join(a.roomId);
    await state(a, (s) => s.players.length === 2);
    const left = new Promise<number>((resolve) => b.onLeave(resolve));
    a.send('lobby:kick', { id: b.sessionId });
    expect(await left).toBe(4004);
    expect((await state(a, (s) => s.players.length === 1)).players[0]!.id).toBe(a.sessionId);
  });
});
