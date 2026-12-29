import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  type OnDestroy,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AVATARS, SECRET_TRAP_COUNT } from '@mots-mines/shared';
import { GameClient } from '../core/game-client.service';
import { bombMotion } from '../core/bomb-motion';
import { PartyTableComponent } from '../components/party-table.component';
@Component({
  standalone: true,
  styleUrl: './room.component.css',
  imports: [FormsModule, PartyTableComponent],
  templateUrl: './room.component.html',
  host: { '[class.in-game]': 'game.inGame()' },
})
export class RoomComponent implements OnInit, OnDestroy {
  readonly game = inject(GameClient);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly avatars = AVATARS;
  readonly trapCount = SECRET_TRAP_COUNT;
  readonly trapMarkers = Array.from({ length: SECRET_TRAP_COUNT }, (_, index) => index);
  word = '';
  copied = signal(false);
  copyMessage = signal('');
  private now = signal(performance.now());
  readonly wordInput = viewChild<ElementRef<HTMLInputElement>>('wordInput');
  private focusedTurn = 0;
  private focusedInput: HTMLInputElement | null = null;
  private interval = setInterval(() => this.now.set(performance.now()), 50);
  private serverNow = computed(() => {
    this.now();
    return this.game.serverTime();
  });
  readonly remainingMs = computed(() =>
    Math.max(0, (this.game.state()?.bomb?.deadline ?? 0) - this.serverNow()),
  );
  readonly tension = computed(() => bombMotion(this.remainingMs()));
  readonly isMyTurn = computed(() => this.game.state()?.turn?.playerId === this.game.sessionId());
  readonly activePlayer = computed(() =>
    this.game.state()?.players.find((p) => p.id === this.game.state()?.turn?.playerId),
  );
  readonly connectedCount = computed(
    () => this.game.state()?.players.filter((p) => p.connected).length ?? 0,
  );
  readonly canStart = computed(() => {
    const ps = this.game.state()?.players.filter((p) => p.connected) ?? [];
    return ps.length >= 2 && ps.every((p) => p.ready);
  });
  readonly winner = computed(() =>
    this.game.state()?.players.find((p) => p.id === this.game.state()?.winnerId),
  );
  readonly ranking = computed(() =>
    [...(this.game.state()?.players ?? [])].sort(
      (a, b) =>
        Number(b.id === this.game.state()?.winnerId) -
          Number(a.id === this.game.state()?.winnerId) ||
        b.lives - a.lives ||
        (b.eliminatedAt ?? 0) - (a.eliminatedAt ?? 0) ||
        b.score - a.score,
    ),
  );
  readonly duration = computed(() => {
    const s = this.game.state();
    const sec = Math.max(0, Math.round(((s?.finishedAt ?? 0) - (s?.startedAt ?? 0)) / 1000));
    return Math.floor(sec / 60) + ':' + (sec % 60).toString().padStart(2, '0');
  });
  constructor() {
    effect(() => {
      const input = this.wordInput();
      const turn = this.game.state()?.turn?.id;
      if (
        this.isMyTurn() &&
        input &&
        turn &&
        (this.focusedTurn !== turn || this.focusedInput !== input.nativeElement)
      ) {
        this.focusedTurn = turn;
        this.focusedInput = input.nativeElement;
        this.word = '';
        queueMicrotask(() => input.nativeElement.focus());
      }
    });
  }
  async ngOnInit(): Promise<void> {
    const code = (this.route.snapshot.paramMap.get('code') ?? '').toUpperCase();
    if (!(await this.game.restore(code)))
      await this.router.navigate(['/'], { queryParams: { salon: code } });
  }
  ngOnDestroy(): void {
    clearInterval(this.interval);
  }
  toggleReady(): void {
    this.game.send('lobby:ready', { ready: !this.game.me()?.ready });
  }
  configure(key: 'lives', value: string): void {
    const settings = this.game.state()?.settings;
    if (settings) this.game.send('lobby:configure', { ...settings, [key]: Number(value) });
  }
  submit(): void {
    const turn = this.game.state()?.turn;
    if (turn && this.word.trim())
      this.game.send('turn:submit', { turnId: turn.id, word: this.word });
  }
  async copyInvite(): Promise<void> {
    const code = this.game.state()?.code;
    try {
      await navigator.clipboard.writeText(location.origin + '/salon/' + code);
      this.copied.set(true);
      this.copyMessage.set('À partager avec la bande !');
    } catch {
      this.copyMessage.set('Copie le code ' + code + ' et partage-le avec tes amis.');
    }
  }
  async leave(): Promise<void> {
    await this.game.leave();
    await this.router.navigate(['/']);
  }
  resultMessage(): string {
    const r = this.game.state()?.latestResult;
    if (!r) return '';
    const name =
      this.game.state()?.players.find((p) => p.id === r.playerId)?.nickname ?? 'Ce joueur';
    return r.outcome === 'accepted'
      ? r.word?.toUpperCase() + ' ✓ La bombe passe !'
      : r.outcome === 'forbidden_word'
        ? 'BOUM ! ' + name + ' a marché sur un piège.'
        : r.outcome === 'abandoned'
          ? name + ' a quitté la partie.'
          : 'BOUM ! Trop tard pour ' + name + '.';
  }
}
