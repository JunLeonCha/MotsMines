import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import dictionary from 'dictionary-fr';
import nspell from 'nspell';
import {
  isSingleWord,
  normalizeFrenchWord,
  SECRET_TRAP_COUNT,
  MIN_REMAINING_ANSWERS,
} from '../packages/shared/src/index.js';

const root = new URL('../', import.meta.url);
const read = (path: string) => readFile(new URL(path, root), 'utf8');
const tokens = (text: string) =>
  text
    .split('\n')
    .filter((l) => !l.startsWith('#'))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean);
const blocked = new Set(tokens(await read('data/sources/exclusions.txt')).map(normalizeFrenchWord));
const spell = nspell({ aff: Buffer.from(dictionary.aff), dic: Buffer.from(dictionary.dic) });
const words = new Set<string>();
function add(form: string): void {
  if (!/^[\p{Ll}œæ]+$/u.test(form) || !spell.correct(form)) return;
  const canonical = normalizeFrenchWord(form);
  if (isSingleWord(canonical) && !blocked.has(canonical)) words.add(canonical);
}
// dictionary-fr uses FLAG long. Expand declared suffixes (including continuation
// flags), then let nspell verify every generated surface. Apostrophe prefixes
// are intentionally excluded by the single-word policy.
interface Affix {
  strip: string;
  add: string;
  next: string[];
  condition: RegExp;
}
const suffixes = new Map<string, Affix[]>();
for (const line of Buffer.from(dictionary.aff).toString('utf8').split('\n')) {
  const fields = line.trim().split(/\s+/);
  if (fields[0] !== 'SFX' || fields.length < 5) continue;
  const [, flag, strip, rawAdd, condition] = fields;
  const [append = '', continuation = ''] = rawAdd!.split('/');
  const rules = suffixes.get(flag!) ?? [];
  rules.push({
    strip: strip === '0' ? '' : strip!,
    add: append === '0' ? '' : append,
    next: continuation.match(/.{2}/g) ?? [],
    condition: new RegExp(`${condition}$`, 'u'),
  });
  suffixes.set(flag!, rules);
}
function expand(form: string, flags: string[], depth = 0): void {
  add(form);
  if (depth > 2) return;
  for (const flag of flags)
    for (const rule of suffixes.get(flag) ?? []) {
      if (rule.condition.test(form) && form.endsWith(rule.strip)) {
        const stem = rule.strip ? form.slice(0, -rule.strip.length) : form;
        expand(stem + rule.add, rule.next, depth + 1);
      }
    }
}
for (const line of Buffer.from(dictionary.dic).toString('utf8').split('\n').slice(1)) {
  const [entry] = line.trim().split(/\s+/);
  const [form, flags = ''] = (entry ?? '').split('/');
  if (form && /^[\p{Ll}œæ]+$/u.test(form)) expand(form, flags.match(/.{2}/g) ?? []);
}
const requestedCommon = tokens(await read('data/sources/common.txt'));
for (const word of [...requestedCommon, ...tokens(await read('data/sources/additions.txt'))])
  add(word);
const common = [...new Set(requestedCommon.map(normalizeFrenchWord))]
  .filter((w) => words.has(w))
  .sort();
const candidates = [
  'an',
  'ar',
  'en',
  'er',
  'on',
  'ou',
  'or',
  'in',
  'ai',
  'au',
  'al',
  'at',
  'ch',
  're',
  'ri',
  'ro',
  'ra',
  'te',
  'ti',
  'ta',
  'le',
  'li',
  'la',
  'me',
  'ma',
  'ne',
  'pa',
  'po',
  'co',
  'ent',
  'eur',
  'ion',
  'ant',
  'cha',
  'che',
  'par',
  'ter',
  'age',
  'ier',
  'our',
  'ain',
];
const sortedWords = [...words].sort();
const fragments = candidates.filter(
  (f) =>
    common.filter((w) => w.includes(f)).length >= SECRET_TRAP_COUNT &&
    sortedWords.filter((w) => w.includes(f)).length >= MIN_REMAINING_ANSWERS + SECRET_TRAP_COUNT,
);
const data = { version: 'fr-grammalecte-7.5-mm2', words: sortedWords, common, fragments };
const raw = JSON.stringify(data) + '\n';
const sha256 = createHash('sha256').update(raw).digest('hex');
const manifest = {
  version: data.version,
  sha256,
  wordCount: words.size,
  commonCount: common.length,
  fragments,
  source: 'dictionary-fr@3.0.0 / Grammalecte classique 7.5',
  sourceUrl: 'https://grammalecte.net/',
  license: 'MPL-2.0',
  dicSha256: createHash('sha256').update(dictionary.dic).digest('hex'),
  affSha256: createHash('sha256').update(dictionary.aff).digest('hex'),
  policy:
    'Lowercase entries + declared suffixes verified by nspell; 3–28 ASCII canonical letters, no proper names identifiable by uppercase, no punctuation; exclusions.txt; curated common traps.',
};
if (process.argv.includes('--verify')) {
  if (
    raw !== (await read('data/generated/lexicon-v1.json')) ||
    JSON.stringify(manifest, null, 2) + '\n' !== (await read('data/generated/manifest.json'))
  )
    throw new Error('Lexique périmé : npm run lexicon:build');
  console.log(
    `Lexique vérifié : ${words.size} mots, ${fragments.length} fragments, SHA-256 ${sha256}`,
  );
} else {
  await mkdir(new URL('data/generated/', root), { recursive: true });
  await writeFile(new URL('data/generated/lexicon-v1.json', root), raw);
  await writeFile(
    new URL('data/generated/manifest.json', root),
    JSON.stringify(manifest, null, 2) + '\n',
  );
  await copyFile(
    new URL('../node_modules/dictionary-fr/license', import.meta.url),
    new URL('data/sources/GRAMMALECTE-LICENSE.txt', root),
  );
  console.log(
    `Lexique compilé : ${words.size} mots, ${common.length} pièges usuels, ${fragments.length} fragments.`,
  );
}
