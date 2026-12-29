import { Injectable, signal } from '@angular/core';
import {
  defaultPreferences,
  loadPreferences,
  savePreferences,
  type Preferences,
  type StoragePort,
} from './preferences';
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private storage: StoragePort | null = (() => {
    try {
      return localStorage;
    } catch {
      return null;
    }
  })();
  readonly value = signal(loadPreferences(this.storage));
  private audio: AudioContext | null = null;
  update(patch: Partial<Preferences>): void {
    this.value.update((v) => ({ ...v, ...patch }));
    savePreferences(this.storage, this.value());
  }
  reset(): void {
    this.value.set({ ...defaultPreferences });
    savePreferences(this.storage, this.value());
  }
  unlockSound(): void {
    if (!this.value().soundEnabled) return;
    try {
      this.audio ??= new AudioContext();
      void this.audio.resume();
    } catch {
      /* browser may deny audio */
    }
  }
  play(explosion: boolean): void {
    if (!this.value().soundEnabled || !this.audio || this.audio.state !== 'running') return;
    const osc = this.audio.createOscillator(),
      gain = this.audio.createGain(),
      now = this.audio.currentTime;
    osc.type = explosion ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(explosion ? 120 : 520, now);
    osc.frequency.exponentialRampToValueAtTime(explosion ? 25 : 850, now + 0.18);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(this.audio.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}
