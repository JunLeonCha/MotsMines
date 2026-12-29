import { randomBytes, randomInt } from 'node:crypto';
import { Room, ServerError, type Client } from '@colyseus/core';
import { Game, RuleError } from '../domain/game.js';
import { GameSession } from '../application/game-session.js';
import { SeededRandom } from './random.js';
import { loadLexicon } from './lexicon.js';
import { validNickname, type JoinOptions } from '../../../../packages/shared/src/index.js';
import type { Lexicon } from '../domain/ports.js';

const lexicon = loadLexicon();
const codes = new Set<string>();
const clock = { monotonic: () => performance.now(), epoch: () => Date.now() };
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const metrics = {
  rooms: 0,
  connections: 0,
  reconnects: 0,
  accepted: 0,
  forbidden: 0,
  timeouts: 0,
  rejections: 0,
};

export class GameRoom extends Room {
  protected readonly lexicon: Lexicon = lexicon;
  private session!: GameSession;
  private lastActivity = performance.now();
  private observedTurn = 0;
  maxClients = 10;
  async onCreate(): Promise<void> {
    if (codes.size >= Number(process.env['MAX_ROOMS'] ?? 100))
      throw new ServerError(503, 'Tous les salons sont occupés, réessaie plus tard.');
    let code: string;
    do {
      code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
    } while (codes.has(code));
    this.roomId = code;
    codes.add(code);
    metrics.rooms++;
    this.session = new GameSession(
      new Game(code, clock, this.lexicon, new SeededRandom(randomBytes(4).readUInt32LE())),
      clock,
    );
    await this.setPrivate(true);
    this.setSimulationInterval(() => {
      if (this.session.game.tick()) this.publish();
      if (performance.now() - this.lastActivity > 30 * 60_000) void this.disconnect(4000);
    }, 25);
    this.onMessage('*', (client, type, payload) => {
      try {
        this.lastActivity = performance.now();
        const result = this.session.command(client.sessionId, String(type), payload);
        if (result.rejected) {
          metrics.rejections++;
          client.send('turn:rejected', { reason: result.rejected });
          return;
        }
        if (result.kickId) this.clients.find((c) => c.sessionId === result.kickId)?.leave(4004);
        this.publish();
      } catch (error) {
        if (error instanceof RuleError) client.send('command:error', { message: error.message });
        else {
          console.error('room_command_failed');
          client.send('command:error', { message: 'Une erreur technique est survenue.' });
        }
      }
    });
  }
  onAuth(_client: Client, options: JoinOptions): boolean {
    if (
      !validNickname(options?.nickname) ||
      !Number.isInteger(options?.avatar) ||
      options.avatar < 0 ||
      options.avatar > 7
    )
      throw new ServerError(400, 'Pseudo ou avatar invalide.');
    return true;
  }
  onJoin(client: Client, options: JoinOptions): void {
    try {
      this.session.game.join(client.sessionId, options);
    } catch (e) {
      throw new ServerError(400, e instanceof Error ? e.message : 'Salon indisponible.');
    }
    this.lastActivity = performance.now();
    metrics.connections++;
    this.publish();
  }
  onDrop(client: Client): void {
    this.session.game.disconnect(client.sessionId);
    this.publish();
    // Do not await: Colyseus 0.18 owns the eventual onReconnect/onLeave hooks.
    void this.allowReconnection(client, 30).catch(() => {});
  }
  onReconnect(client: Client): void {
    this.session.game.reconnect(client.sessionId);
    metrics.reconnects++;
    this.publish();
  }
  onLeave(client: Client): void {
    this.session.game.leave(client.sessionId);
    this.session.forget(client.sessionId);
    metrics.connections = Math.max(0, metrics.connections - 1);
    this.publish();
  }
  onDispose(): void {
    codes.delete(this.roomId);
    metrics.rooms = Math.max(0, metrics.rooms - 1);
  }
  private publish(): void {
    const view = this.session.game.snapshot();
    const result = view.latestResult;
    if (result && result.turnId !== this.observedTurn) {
      this.observedTurn = result.turnId;
      if (result.outcome === 'accepted') metrics.accepted++;
      if (result.outcome === 'forbidden_word') metrics.forbidden++;
      if (result.outcome === 'timeout') metrics.timeouts++;
    }
    this.broadcast('game:state', view);
  }
}
