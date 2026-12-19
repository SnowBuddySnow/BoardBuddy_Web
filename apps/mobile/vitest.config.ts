import { defineConfig } from 'vitest/config';

// Unit tests for app logic that does not need a device. Expo and React Native modules are mocked
// per test; screens and native behavior are covered by device QA.
export default defineConfig({
    test: {
        include: ['src/**/*.test.ts'],
        environment: 'node',
    },
});
