import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/engine', 'api', 'apps/web'],
    passWithNoTests: true,
  },
});
