import { configurePlatform } from '../src/platform';

// Browser-like bindings for shared tests. Each test file opts into jsdom where it needs storage.
// vi.stubEnv writes process.env, so the base URL is read from there on every call.
const env = () => (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

configurePlatform({
    storage: {
        getItem: key => localStorage.getItem(key),
        setItem: (key, value) => localStorage.setItem(key, value),
        removeItem: key => localStorage.removeItem(key),
    },
    apiBaseUrl: () => env().VITE_API_BASE_URL,
    isDev: () => true,
    onSessionExpired: () => {
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('boardbuddy:session-expired'));
    },
    onSessionInvalidated: () => {},
});
