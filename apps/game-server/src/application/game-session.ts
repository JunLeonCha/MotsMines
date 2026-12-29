import { Game, RuleError } from '../domain/game.js';
import type { Clock } from '../domain/ports.js';
import type { Settings } from '../../../../packages/shared/src/index.js';

/** Application boundary: commands use the authenticated connection ID only. */
export class GameSession {
  private windows = new Map<string, { start: number; count: number }>();
  constructor(
    readonly game: Game,
    private readonly clock: Clock,
  ) {}
  forget(id: string): void {
    this.windows.delete(id + ':turn');
    this.windows.delete(id + ':control');
  }
  command(id: string, type: string, payload: unknown): { rejected?: string; kickId?: string } {
    const key = id + (type === 'turn:submit' ? ':turn' : ':control');
    const limit = type === 'turn:submit' ? 5 : 20;
    const now = this.clock.monotonic(),
      window = this.windows.get(key);
    if (!window || now - window.start >= 1000) this.windows.set(key, { start: now, count: 1 });
    else if (++window.count > limit) return { rejected: 'rate_limited' };
    const data = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    switch (type) {
      case 'state:request':
        return {};
      case 'lobby:ready':
        this.game.ready(id, data['ready'] as boolean);
        return {};
      case 'lobby:configure':
        this.game.configure(id, data as unknown as Settings);
        return {};
      case 'game:start':
        this.game.start(id);
        return {};
      case 'game:rematch':
        this.game.start(id, true);
        return {};
      case 'lobby:kick': {
        if (typeof data['id'] !== 'string') throw new RuleError('Joueur invalide.');
        this.game.kick(id, data['id']);
        return { kickId: data['id'] };
      }
      case 'turn:submit': {
        const result = this.game.submit(id, data['turnId'], data['word']);
        return result.kind === 'rejected' ? { rejected: result.reason } : {};
      }
      default:
        throw new RuleError('Message non reconnu.');
    }
  }
}
