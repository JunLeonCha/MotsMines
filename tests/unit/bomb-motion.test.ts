import { describe, it, expect } from 'vitest';
import { bombMotion } from '../../apps/web/src/app/core/bomb-motion.js';

describe('hidden-clock bomb animation', () => {
  it('gets faster, stronger and redder as the hidden deadline approaches', () => {
    let previous = bombMotion(15_000);
    for (const remaining of [12_000, 9000, 6000, 3000, 0]) {
      const motion = bombMotion(remaining);
      expect(motion.shakeSeconds).toBeLessThanOrEqual(previous.shakeSeconds);
      expect(motion.blinkSeconds).toBeLessThanOrEqual(previous.blinkSeconds);
      expect(motion.distancePx).toBeGreaterThanOrEqual(previous.distancePx);
      expect(motion.rotationDegrees).toBeGreaterThanOrEqual(previous.rotationDegrees);
      expect(motion.redOpacity).toBeGreaterThanOrEqual(previous.redOpacity);
      expect(motion.blinkSeconds).toBeGreaterThanOrEqual(0.65);
      previous = motion;
    }
    expect(bombMotion(12_000).level).toBe('calm');
    expect(bombMotion(0).level).toBe('critical');
  });
  it.each([9000, 6000, 3000])('provides a qualitative external label at %i ms', (remaining) => {
    expect(bombMotion(remaining).label).not.toMatch(/\d|seconde|bonus/);
  });
  it('calms down after a successful response grants breathing room', () => {
    const before = bombMotion(2000),
      after = bombMotion(5000);
    expect(after.shakeSeconds).toBeGreaterThan(before.shakeSeconds);
    expect(after.blinkSeconds).toBeGreaterThan(before.blinkSeconds);
    expect(after.redOpacity).toBeLessThan(before.redOpacity);
  });
  it('clamps expired, oversized and unavailable estimates', () => {
    expect(bombMotion(-100)).toEqual(bombMotion(0));
    for (const value of [Infinity, NaN, 100_000])
      expect(bombMotion(value)).toEqual(bombMotion(12_000));
  });
});
