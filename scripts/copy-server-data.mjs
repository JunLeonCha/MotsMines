import { cpSync, mkdirSync } from 'node:fs';
mkdirSync(new URL('../dist/server/data/', import.meta.url), { recursive: true });
cpSync(
  new URL('../data/generated/', import.meta.url),
  new URL('../dist/server/data/generated/', import.meta.url),
  { recursive: true },
);
