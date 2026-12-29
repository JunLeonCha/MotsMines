import { describe, it, expect } from 'vitest';
import {
  defaultPreferences,
  loadPreferences,
  savePreferences,
  PREFERENCES_KEY,
  type StoragePort,
} from '../../apps/web/src/app/core/preferences.js';
class MemoryStorage implements StoragePort {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}
describe('browser-local preferences', () => {
  it('restores preferences after a new load', () => {
    const storage = new MemoryStorage();
    const p = { nickname: 'Élodie', avatar: 2, soundEnabled: false, reducedMotion: true };
    savePreferences(storage, p);
    expect(loadPreferences(storage)).toEqual(p);
  });
  it('falls back when storage is unavailable', () => {
    expect(loadPreferences(null)).toEqual(defaultPreferences);
    expect(() => savePreferences(null, defaultPreferences)).not.toThrow();
  });
  it('handles browser security errors on reads and writes', () => {
    const storage = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceeded');
      },
      removeItem() {},
    };
    expect(loadPreferences(storage)).toEqual(defaultPreferences);
    expect(() => savePreferences(storage, defaultPreferences)).not.toThrow();
  });
  it.each([
    'broken',
    'null',
    '42',
    '"string"',
    '[]',
    '{"nickname":44,"avatar":99,"soundEnabled":0,"reducedMotion":"yes"}',
  ])('sanitizes bad JSON %s', (value) => {
    const s = new MemoryStorage();
    s.setItem(PREFERENCES_KEY, value);
    expect(loadPreferences(s)).toEqual(defaultPreferences);
  });
  it('validates each field independently', () => {
    const s = new MemoryStorage();
    s.setItem(
      PREFERENCES_KEY,
      JSON.stringify({
        nickname: 'x'.repeat(21),
        avatar: -1,
        soundEnabled: false,
        reducedMotion: true,
        token: 'never-read',
      }),
    );
    expect(loadPreferences(s)).toEqual({
      ...defaultPreferences,
      soundEnabled: false,
      reducedMotion: true,
    });
  });
});
