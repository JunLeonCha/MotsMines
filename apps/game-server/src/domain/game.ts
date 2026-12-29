import {
  RULES_VERSION,
  BOMB_INITIAL_SECONDS,
  BOMB_BONUS_SECONDS,
  normalizeFrenchWord,
  validNickname,
  type GameView,
  type JoinOptions,
  type Outcome,
  type PlayerView,
  type Rejection,
  type Settings,
} from '../../../../packages/shared/src/index.js';
import type { Clock, Lexicon, Random } from './ports.js';
import { validateWord } from './word-validator.js';

export class RuleError extends Error {}
export type Submission = { kind: 'resolved' } | { kind: 'rejected'; reason: Rejection };

/** Aggregate root. All mutations are synchronous; no transport or system clock in this model. */
export class Game {
  private state: Omit<GameView, 'serverNow'>;
  private used = new Set<string>();
  private recent: string[] = [];
  private turnSequence = 0;
  private deadline = 0;
  private newBombPending = true;
  private transitionDeadline = 0;
  private nextIndex = 0;
  private departed = new Set<string>();
  private traps: readonly string[] = [];
  constructor(
    code: string,
    private readonly clock: Clock,
    private readonly lexicon: Lexicon,
    private readonly random: Random,
  ) {
    this.state = {
      code,
      hostId: '',
      phase: 'lobby',
      settings: { lives: 2 },
      players: [],
      turn: null,
      bomb: null,
      latestResult: null,
      winnerId: null,
      finishReason: null,
      startedAt: 0,
      finishedAt: 0,
      transitionAt: 0,
      acceptedCount: 0,
      lexiconVersion: lexicon.version,
      rulesVersion: RULES_VERSION,
    };
  }
  snapshot(): GameView {
    return structuredClone({ ...this.state, serverNow: this.clock.epoch() });
  }
  join(id: string, options: JoinOptions): void {
    if (
      !validNickname(options?.nickname) ||
      !Number.isInteger(options.avatar) ||
      options.avatar < 0 ||
      options.avatar > 7
    )
      throw new RuleError('Choisis un pseudo de 2 à 20 caractères et un avatar valide.');
    if (this.state.players.length >= 10)
      throw new RuleError('Ce salon est complet (10 personnes maximum).');
    if (this.state.players.some((p) => p.id === id))
      throw new RuleError('Cette session est déjà dans le salon.');
    const spectator = !['lobby', 'finished'].includes(this.state.phase);
    this.state.players.push({
      id,
      nickname: options.nickname.trim(),
      avatar: options.avatar,
      ready: false,
      connected: true,
      lives: spectator ? 0 : this.state.settings.lives,
      score: 0,
      explosions: 0,
      spectator,
      eliminatedAt: null,
    });
    if (!this.state.hostId) this.state.hostId = id;
  }
  ready(id: string, ready: boolean): void {
    if (this.state.phase !== 'lobby' && this.state.phase !== 'finished')
      throw new RuleError('La partie est déjà lancée.');
    if (typeof ready !== 'boolean') throw new RuleError('État prêt invalide.');
    this.player(id).ready = ready;
  }
  configure(id: string, settings: Settings): void {
    this.assertHost(id);
    if (this.state.phase !== 'lobby' && this.state.phase !== 'finished')
      throw new RuleError('Les options sont figées pendant la partie.');
    if (!Number.isInteger(settings?.lives) || settings.lives < 1 || settings.lives > 3)
      throw new RuleError('Choisis 1 à 3 vies.');
    if (Object.keys(settings).some((key) => key !== 'lives'))
      throw new RuleError('Le chronomètre est global à la bombe et ne se configure pas.');
    this.state.settings = { lives: settings.lives };
  }
  start(id: string, rematch = false): void {
    this.assertHost(id);
    if (this.state.phase !== (rematch ? 'finished' : 'lobby'))
      throw new RuleError('Cette action est indisponible dans cette phase.');
    const connected = this.state.players.filter((p) => p.connected);
    if (connected.length < 2) throw new RuleError('Il faut au moins deux personnes connectées.');
    if (connected.some((p) => !p.ready)) throw new RuleError('Tout le monde doit être prêt.');
    this.state.players = this.state.players.filter((p) => !this.departed.has(p.id));
    this.departed.clear();
    this.used.clear();
    this.recent = [];
    this.nextIndex = 0;
    this.newBombPending = true;
    this.state.bomb = null;
    for (const p of this.state.players) {
      Object.assign(p, {
        lives: p.connected ? this.state.settings.lives : 0,
        score: 0,
        explosions: 0,
        spectator: !p.connected,
        eliminatedAt: null,
      });
    }
    Object.assign(this.state, {
      phase: 'countdown',
      turn: null,
      latestResult: null,
      winnerId: null,
      finishReason: null,
      startedAt: this.clock.epoch(),
      finishedAt: 0,
      acceptedCount: 0,
    });
    this.transition(3000);
  }
  submit(id: string, turnId: unknown, input: unknown): Submission {
    this.player(id);
    const turn = this.state.turn;
    if (!turn || this.state.phase !== 'playing' || turn.id !== turnId)
      return { kind: 'rejected', reason: 'stale_turn' };
    if (turn.playerId !== id) return { kind: 'rejected', reason: 'not_your_turn' };
    if (this.clock.monotonic() >= this.deadline) {
      this.resolve('timeout');
      return { kind: 'resolved' };
    }
    const result = validateWord(input, turn.fragment, this.traps, this.used, (word) =>
      this.lexicon.has(word),
    );
    // Every well-formed proposal is spent for the entire room, even a rejected
    // word or a trap. Unauthorized, stale and malformed input never consumes it.
    if (result.kind !== 'rejected' || result.reason !== 'invalid_format')
      this.used.add(normalizeFrenchWord(input as string));
    if (result.kind === 'rejected') return result;
    this.resolve(result.kind, result.word);
    return { kind: 'resolved' };
  }
  /** Pump called by a server scheduler. Stale/duplicate callbacks cannot resolve a closed turn. */
  tick(): boolean {
    const now = this.clock.monotonic();
    if (this.state.phase === 'playing' && now >= this.deadline) {
      this.resolve('timeout');
      return true;
    }
    if (
      (this.state.phase === 'countdown' || this.state.phase === 'resolving') &&
      now >= this.transitionDeadline
    ) {
      this.beginTurn();
      return true;
    }
    return false;
  }
  disconnect(id: string): void {
    this.player(id).connected = false;
    if (this.state.hostId === id) this.transferHost();
  }
  reconnect(id: string): void {
    this.player(id).connected = true;
    if (!this.state.hostId) this.state.hostId = id;
  }
  leave(id: string): void {
    const p = this.state.players.find((p) => p.id === id);
    if (!p) return;
    this.departed.add(id);
    const inGame = ['playing', 'countdown', 'resolving'].includes(this.state.phase);
    if (inGame) {
      p.connected = false;
      p.spectator = true;
      p.lives = 0;
      p.eliminatedAt ??= this.clock.epoch();
      if (this.state.phase === 'playing' && this.state.turn?.playerId === id)
        this.resolve('abandoned');
      else this.checkFinished();
    } else if (this.state.phase === 'finished') p.connected = false;
    else this.state.players = this.state.players.filter((p) => p.id !== id);
    if (this.state.hostId === id) this.transferHost();
  }
  kick(hostId: string, id: string): void {
    this.assertHost(hostId);
    if (this.state.phase !== 'lobby' || id === hostId)
      throw new RuleError('Expulsion possible uniquement avant la partie, pour un autre joueur.');
    this.player(id);
    this.leave(id);
  }
  private resolve(outcome: Outcome, word?: string): void {
    if (this.state.phase !== 'playing' || !this.state.turn) return;
    // Close first. The event loop has no await between validation and this mutation.
    this.state.phase = 'resolving';
    const turn = this.state.turn,
      player = this.player(turn.playerId);
    this.state.latestResult = {
      turnId: turn.id,
      playerId: player.id,
      outcome,
      ...(outcome === 'accepted' && word ? { word } : {}),
    };
    if (outcome === 'accepted' && word) {
      this.deadline += BOMB_BONUS_SECONDS * 1000;
      this.state.bomb!.deadline += BOMB_BONUS_SECONDS * 1000;
      player.score++;
      this.state.acceptedCount++;
    } else if (outcome !== 'abandoned') {
      this.newBombPending = true;
      player.lives = Math.max(0, player.lives - 1);
      player.explosions++;
      if (!player.lives) {
        player.spectator = true;
        player.eliminatedAt = this.clock.epoch();
      }
    }
    this.nextIndex = (this.state.players.indexOf(player) + 1) % this.state.players.length;
    if (!this.checkFinished()) this.transition(outcome === 'accepted' ? 600 : 1600);
  }
  private beginTurn(): void {
    if (this.checkFinished()) return;
    const challenge = this.lexicon.challenge(this.used, this.recent, this.random);
    if (!challenge) {
      this.finish('lexicon_exhausted');
      return;
    }
    const players = this.state.players;
    let index = this.nextIndex;
    for (let i = 0; i < players.length && !players[index]!.lives; i++)
      index = (index + 1) % players.length;
    const player = players[index]!;
    this.traps = challenge.traps;
    if (this.newBombPending) {
      this.deadline = this.clock.monotonic() + BOMB_INITIAL_SECONDS * 1000;
      this.state.bomb = {
        number: (this.state.bomb?.number ?? 0) + 1,
        deadline: this.clock.epoch() + BOMB_INITIAL_SECONDS * 1000,
      };
      this.newBombPending = false;
    }
    this.state.turn = {
      id: ++this.turnSequence,
      playerId: player.id,
      fragment: challenge.fragment,
    };
    this.state.phase = 'playing';
    this.state.transitionAt = 0;
    this.recent.push(challenge.fragment);
    this.recent = this.recent.slice(-3);
    if (this.clock.monotonic() >= this.deadline) this.resolve('timeout');
  }
  private checkFinished(): boolean {
    const alive = this.state.players.filter((p) => p.lives > 0);
    if (alive.length > 1) return false;
    this.finish(alive.length ? 'last_survivor' : 'no_players');
    return true;
  }
  private finish(reason: GameView['finishReason']): void {
    this.state.phase = 'finished';
    this.state.finishReason = reason;
    this.state.winnerId =
      reason === 'last_survivor' ? this.state.players.find((p) => p.lives > 0)!.id : null;
    this.state.finishedAt = this.clock.epoch();
    this.state.transitionAt = 0;
    for (const p of this.state.players) p.ready = false;
  }
  private transition(ms: number): void {
    this.transitionDeadline = this.clock.monotonic() + ms;
    this.state.transitionAt = this.clock.epoch() + ms;
  }
  private assertHost(id: string): void {
    if (this.state.hostId !== id || !this.player(id).connected)
      throw new RuleError('Seul l’hôte peut faire cela.');
  }
  private player(id: string): PlayerView {
    const p = this.state.players.find((p) => p.id === id);
    if (!p) throw new RuleError('Joueur absent de ce salon.');
    return p;
  }
  private transferHost(): void {
    this.state.hostId = this.state.players.find((p) => p.connected)?.id ?? '';
  }
}
