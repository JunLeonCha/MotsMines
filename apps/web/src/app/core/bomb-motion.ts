import { BOMB_INITIAL_SECONDS } from '@mots-mines/shared';

export interface BombMotion {
  level: 'calm' | 'restless' | 'danger' | 'critical';
  label: string;
  shakeSeconds: number;
  blinkSeconds: number;
  distancePx: number;
  rotationDegrees: number;
  redOpacity: number;
}

/** Presentation only: no countdown or numerical bonus is rendered to the player. */
export function bombMotion(remainingMs: number): BombMotion {
  const budget = BOMB_INITIAL_SECONDS * 1000;
  const remaining = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : budget;
  const tension = Math.max(0, Math.min(1, 1 - remaining / budget));
  const level =
    remaining > 9000
      ? 'calm'
      : remaining > 6000
        ? 'restless'
        : remaining > 3000
          ? 'danger'
          : 'critical';
  const labels = {
    calm: 'La mèche crépite…',
    restless: 'La bombe commence à s’agiter.',
    danger: 'La bombe devient instable !',
    critical: 'La bombe s’affole !',
  };
  return {
    level,
    label: labels[level],
    shakeSeconds: 1.1 - 0.94 * tension,
    // Faster shaking, but the red glow remains below two pulses per second.
    blinkSeconds: 3.2 - 2.55 * tension,
    distancePx: 0.6 + 3.4 * tension,
    rotationDegrees: 0.4 + 3.6 * tension,
    redOpacity: 0.15 + 0.75 * tension,
  };
}
