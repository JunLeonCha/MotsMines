export interface Preferences {
  nickname: string;
  avatar: number;
  soundEnabled: boolean;
  reducedMotion: boolean;
}
export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export const PREFERENCES_KEY = 'mots-mines:preferences:v1';
export const defaultPreferences: Preferences = {
  nickname: '',
  avatar: 0,
  soundEnabled: true,
  reducedMotion: false,
};
export function loadPreferences(storage: StoragePort | null): Preferences {
  try {
    const value: unknown = JSON.parse(storage?.getItem(PREFERENCES_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return { ...defaultPreferences };
    const v = value as Record<string, unknown>;
    return {
      nickname:
        typeof v['nickname'] === 'string' && v['nickname'].length <= 20 ? v['nickname'] : '',
      avatar:
        Number.isInteger(v['avatar']) && Number(v['avatar']) >= 0 && Number(v['avatar']) < 8
          ? Number(v['avatar'])
          : 0,
      soundEnabled: typeof v['soundEnabled'] === 'boolean' ? v['soundEnabled'] : true,
      reducedMotion: typeof v['reducedMotion'] === 'boolean' ? v['reducedMotion'] : false,
    };
  } catch {
    return { ...defaultPreferences };
  }
}
export function savePreferences(storage: StoragePort | null, value: Preferences): void {
  try {
    storage?.setItem(PREFERENCES_KEY, JSON.stringify(value));
  } catch {
    /* temporary preferences keep the game playable */
  }
}
