import { describe, it, expect } from 'vitest';
import {
  seatPosition,
  clockwiseTarget,
  seatedPlayers,
} from '../../apps/web/src/app/core/arena-layout.js';
import { fixture } from './helpers.js';
describe('clockwise circular arena', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10])(
    'places %i seats clockwise from twelve o’clock',
    (count) => {
      for (let index = 0; index < count; index++) {
        const point = seatPosition(index, count);
        expect(Math.hypot(point.x - 50, point.y - 50)).toBeCloseTo(40);
        const degrees = ((Math.atan2(point.x - 50, 50 - point.y) * 180) / Math.PI + 360) % 360;
        expect(degrees).toBeCloseTo((index * 360) / count);
      }
      expect(seatPosition(0, count)).toEqual({ x: 50, y: 10 });
    },
  );
  it('wraps through 360°, skips seats and never moves backwards', () => {
    expect(clockwiseTarget(270, 0, 4)).toBe(360);
    expect(clockwiseTarget(360, 2, 4)).toBe(540);
    expect(clockwiseTarget(540, 3, 4)).toBe(630);
    expect(clockwiseTarget(630, 0, 4)).toBe(720);
  });
  it('does not spin again on duplicate snapshots, including fractional seat angles', () => {
    for (let count = 2; count <= 10; count++) {
      let angle = 0;
      for (let turn = 0; turn < count * 12; turn++) {
        angle = clockwiseTarget(angle, turn % count, count);
        expect(clockwiseTarget(angle, turn % count, count)).toBe(angle);
      }
    }
  });
  it('keeps eliminated seats and ignores late spectators', () => {
    const { game, start } = fixture(3, 1);
    start();
    game.submit('p0', 1, 'banane');
    game.join('observer', { nickname: 'Spectateur', avatar: 2 });
    expect(seatedPlayers(game.snapshot().players).map((p) => p.id)).toEqual(['p0', 'p1', 'p2']);
  });
  it('handles the empty initialization safely', () => {
    expect(seatedPlayers([])).toEqual([]);
    expect(clockwiseTarget(0, 0, 0)).toBe(0);
    expect(seatPosition(0, 0)).toEqual({ x: 50, y: 10 });
  });
});
