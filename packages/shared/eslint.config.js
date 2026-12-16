import js from '@eslint/js'
import tseslint from 'typescript-eslint'

// Globals that exist in a browser but not in React Native. Shared code reaches them through
// the injected platform (src/platform.ts) instead.
const browserOnly = ['window', 'document', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'Blob', 'HTMLElement']
  .map(name => ({ name, message: 'Browser-only global. Inject it through src/platform.ts.' }))

export default tseslint.config(
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['src/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-globals': ['error', ...browserOnly],
      'no-restricted-syntax': ['error', {
        selector: 'MetaProperty[meta.name="import"][property.name="meta"]',
        message: 'import.meta is Vite-specific. Read configuration through src/platform.ts.',
      }],
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['react', 'react-*', 'react/*', 'react-native', 'expo*', '@/*'], message: 'Shared code must not depend on a UI runtime or app aliases.' }],
      }],
    },
  },
  {
    // Tests run under jsdom and may use browser globals to simulate the web platform.
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['src/**/*.test.ts', 'test/**/*.ts'],
  },
)
