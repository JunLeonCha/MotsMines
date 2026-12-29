import { Injectable, computed, inject, signal } from '@angular/core';
import { Client, Room } from '@colyseus/sdk';
import {
  REJECTION_MESSAGES,
  type GameView,
  type JoinOptions,
  type Rejection,
} from '@mots-mines/shared';
import { PreferencesService } from './preferences.service';
const SESSION_KEY = 'mots-mines:session:v1';
@Injectable({ providedIn: 'root' })
export class GameClient {
  private client = new Client(`${location.origin}/game`);
  private room: Room | null = null;
  private preferences = inject(PreferencesService);
  private lastResult = 0;
  private sample = { server: Date.now(), local: performance.now() };
  readonly state = signal<GameView | null>(null);
  readonly inGame = computed(() => {
    const phase = this.state()?.phase;
    return phase === 'countdown' || phase === 'playing' || phase === 'resolving';
  });
  readonly sessionId = signal('');
  readonly error = signal('');
  readonly busy = signal(false);
  readonly connection = signal<'online' | 'reconnecting' | 'offline'>('offline');
  readonly me = computed(() => this.state()?.players.find((p) => p.id === this.sessionId()));
  readonly host = computed(() => this.state()?.hostId === this.sessionId());
  serverTime(): number {
    return this.sample.server + performance.now() - this.sample.local;
  }
  async enter(options: JoinOptions, code?: string): Promise<string | null> {
    if (this.busy()) return null;
    this.busy.set(true);
    this.error.set('');
    this.preferences.unlockSound();
    try {
      if (this.room) await this.leave();
      const room = code
        ? await this.client.joinById(code.toUpperCase().trim(), options)
        : await this.client.create('mots_mines', options);
      this.attach(room);
      return room.roomId;
    } catch {
      this.error.set(
        code
          ? 'Salon indisponible ou complet. Vérifie le code ou crée un nouveau salon.'
          : 'Connexion impossible. Vérifie que le serveur est démarré.',
      );
      return null;
    } finally {
      this.busy.set(false);
    }
  }
  async restore(code: string): Promise<boolean> {
    if (this.room?.roomId === code && this.connection() !== 'offline') return true;
    let saved: { code?: string; token?: string } = {};
    try {
      saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? '{}') as typeof saved;
    } catch {
      /* unavailable storage */
    }
    if (saved.code !== code || typeof saved.token !== 'string') return false;
    this.busy.set(true);
    this.connection.set('reconnecting');
    try {
      this.attach(await this.client.reconnect(saved.token));
      return true;
    } catch {
      this.clearSession();
      this.connection.set('offline');
      this.error.set('Salon indisponible : la reconnexion a expiré ou le serveur a redémarré.');
      return false;
    } finally {
      this.busy.set(false);
    }
  }
  send(type: string, payload: unknown = {}): void {
    this.preferences.unlockSound();
    this.error.set('');
    if (this.connection() !== 'online' || !this.room) {
      this.error.set('Reconnexion en cours… le chronomètre continue.');
      return;
    }
    this.room.send(type, payload);
  }
  async leave(): Promise<void> {
    const room = this.room;
    this.room = null;
    this.clearSession();
    this.state.set(null);
    this.connection.set('offline');
    if (room) await room.leave().catch(() => {});
  }
  private attach(room: Room): void {
    this.room = room;
    this.sessionId.set(room.sessionId);
    this.connection.set('online');
    this.lastResult = 0;
    const persist = () => {
      try {
        sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ code: room.roomId, token: room.reconnectionToken }),
        );
      } catch {
        /* optional reload recovery */
      }
    };
    persist();
    room.onMessage<GameView>('game:state', (state) => {
      this.sample = { server: state.serverNow, local: performance.now() };
      const result = state.latestResult;
      if (result && result.turnId !== this.lastResult) {
        this.lastResult = result.turnId;
        this.preferences.play(result.outcome !== 'accepted');
      }
      if (this.state()?.turn?.id !== state.turn?.id || this.state()?.phase !== state.phase)
        this.error.set('');
      this.state.set(state);
    });
    room.onMessage<{ reason: Rejection }>('turn:rejected', (p) =>
      this.error.set(REJECTION_MESSAGES[p.reason] ?? 'Action refusée.'),
    );
    room.onMessage<{ message: string }>('command:error', (p) => this.error.set(p.message));
    room.onDrop(() => this.connection.set('reconnecting'));
    room.onReconnect(() => {
      this.connection.set('online');
      persist();
      room.send('state:request');
    });
    room.onLeave((code) => {
      if (this.room !== room) return;
      this.connection.set('offline');
      this.clearSession();
      this.error.set(
        code === 4004
          ? 'Tu as été retiré du salon par l’hôte.'
          : 'Salon indisponible. Crée ou rejoins une nouvelle partie.',
      );
    });
    room.onError(() => this.error.set('Connexion interrompue. Réessaie dans un instant.'));
    room.send('state:request');
  }
  private clearSession(): void {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* no storage */
    }
  }
}
