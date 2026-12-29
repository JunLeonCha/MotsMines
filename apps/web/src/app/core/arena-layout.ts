import type { PlayerView } from '@mots-mines/shared';

/** Stable seats: eliminated players keep their place; late spectators stay outside. */
export function seatedPlayers(players: readonly PlayerView[]): PlayerView[] {
  return players.filter((player) => !player.spectator || player.eliminatedAt !== null);
}

/** Index zero is at twelve o'clock, then every index advances clockwise. */
export function seatPosition(index: number, count: number): { x: number; y: number } {
  const radians = (2 * Math.PI * index) / Math.max(1, count);
  return { x: 50 + 40 * Math.sin(radians), y: 50 - 40 * Math.cos(radians) };
}

/** Unwrapped angles stop CSS taking the counter-clockwise shortcut at 360°. */
export function clockwiseTarget(current: number, index: number, count: number): number {
  const target = (360 * index) / Math.max(1, count);
  const normalized = ((current % 360) + 360) % 360;
  const delta = (target - normalized + 360) % 360;
  return delta < 1e-7 || 360 - delta < 1e-7 ? current : current + delta;
}
