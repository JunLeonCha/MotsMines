import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'apps/game-server/src/domain/**/*.ts',
        'apps/game-server/src/application/game-session.ts',
        'apps/game-server/src/infrastructure/lexicon.ts',
        'apps/game-server/src/infrastructure/random.ts',
        'apps/web/src/app/core/preferences.ts',
        'apps/web/src/app/core/arena-layout.ts',
        'apps/web/src/app/core/bomb-motion.ts',
        'packages/shared/src/**/*.ts',
      ],
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 85 },
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
