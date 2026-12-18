import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    setupFiles: ['test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['**/*.test.ts'],
      reportsDirectory: 'output/test-results/coverage',
      reporter: ['text-summary', 'html', 'lcov'],
      reportOnFailure: true,
      thresholds: {
        'src/lib/axios.ts': { lines: 97, branches: 90 },
      },
    },
  },
})
