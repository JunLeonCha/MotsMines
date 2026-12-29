export const AVATARS = ['💣', '🦊', '👾', '🐸', '🐙', '🤖', '🐱', '🦁'] as const;
export const RULES_VERSION = 'syllabe-piegee-global-bomb-v4';
export const SECRET_TRAP_COUNT = 8;
export const MIN_REMAINING_ANSWERS = 20;
export const BOMB_INITIAL_SECONDS = 12;
export const BOMB_BONUS_SECONDS = 3;
export type Phase = 'lobby' | 'countdown' | 'playing' | 'resolving' | 'finished';
export type Rejection =
  | 'invalid_format'
  | 'missing_fragment'
  | 'already_used'
  | 'unknown_word'
  | 'not_your_turn'
  | 'stale_turn'
  | 'rate_limited';
export type Outcome = 'accepted' | 'forbidden_word' | 'timeout' | 'abandoned';
export interface Settings {
  lives: number;
}
export interface PlayerView {
  id: string;
  nickname: string;
  avatar: number;
  connected: boolean;
  ready: boolean;
  lives: number;
  score: number;
  explosions: number;
  spectator: boolean;
  eliminatedAt: number | null;
}
export interface TurnView {
  id: number;
  playerId: string;
  fragment: string;
}
export interface BombView {
  number: number;
  deadline: number;
}
export interface ResultView {
  turnId: number;
  playerId: string;
  outcome: Outcome;
  word?: string;
}
export interface GameView {
  code: string;
  hostId: string;
  phase: Phase;
  settings: Settings;
  players: PlayerView[];
  turn: TurnView | null;
  bomb: BombView | null;
  latestResult: ResultView | null;
  winnerId: string | null;
  finishReason: 'last_survivor' | 'lexicon_exhausted' | 'no_players' | null;
  startedAt: number;
  finishedAt: number;
  transitionAt: number;
  acceptedCount: number;
  lexiconVersion: string;
  rulesVersion: string;
  serverNow: number;
}
export interface JoinOptions {
  nickname: string;
  avatar: number;
}
export interface SubmitCommand {
  turnId: number;
  word: string;
}
export const REJECTION_MESSAGES: Record<Rejection, string> = {
  invalid_format: 'Un seul mot de 3 à 28 lettres, sans tiret ni apostrophe.',
  missing_fragment: 'Le fragment manque dans ce mot. Essaie encore !',
  already_used: 'Ce mot a déjà été proposé dans cette partie. Choisis-en un autre.',
  unknown_word: 'Ce mot est absent du lexique du jeu. Essaie encore !',
  not_your_turn: 'La bombe est chez un autre joueur.',
  stale_turn: 'Ce tour est déjà terminé.',
  rate_limited: 'Un peu moins vite : cinq essais par seconde maximum.',
};
export function normalizeFrenchWord(input: string): string {
  return input
    .trim()
    .toLocaleLowerCase('fr')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}
export function isSingleWord(word: string): boolean {
  return /^[a-z]{3,28}$/.test(word);
}
export function validNickname(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length >= 2 &&
    value.trim().length <= 20 &&
    /^[\p{L}\p{N} _.-]+$/u.test(value.trim()) &&
    !/(?:nazi|hitler|connard|salope|encule)/.test(normalizeFrenchWord(value))
  );
}
