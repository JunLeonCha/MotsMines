import { Component, computed, effect, input, signal, untracked } from '@angular/core';
import { AVATARS, type GameView } from '@mots-mines/shared';
import { clockwiseTarget, seatedPlayers, seatPosition } from '../core/arena-layout';
import { bombMotion } from '../core/bomb-motion';

@Component({
  selector: 'mm-party-table',
  standalone: true,
  styleUrl: './party-table.component.css',
  templateUrl: './party-table.component.html',
})
export class PartyTableComponent {
  readonly state = input.required<GameView>();
  readonly sessionId = input.required<string>();
  readonly remainingMs = input.required<number>();
  readonly motion = computed(() => bombMotion(this.state().bomb ? this.remainingMs() : Infinity));
  readonly avatars = AVATARS;
  readonly seats = computed(() => seatedPlayers(this.state().players));
  readonly exploding = computed(
    () => this.state().phase === 'resolving' && this.state().latestResult?.outcome !== 'accepted',
  );
  readonly targetName = computed(
    () =>
      this.state().players.find((p) => p.id === this.state().turn?.playerId)?.nickname ??
      'personne',
  );
  readonly angle = signal(0);
  constructor() {
    effect(() => {
      const players = this.seats(),
        target = this.state().turn?.playerId;
      const index = players.findIndex((p) => p.id === target);
      if (index >= 0) this.angle.set(clockwiseTarget(untracked(this.angle), index, players.length));
    });
  }
  position(index: number): { x: number; y: number } {
    return seatPosition(index, this.seats().length);
  }
}
