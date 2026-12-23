import { configurePlatform } from '@boardbuddy/shared/platform';
import { browserStorage } from './lib/browserSession';
import { AUTH_SESSION_EXPIRED } from '@boardbuddy/shared/lib/session';

// Browser bindings for @boardbuddy/shared. Imported first by main.tsx and by the Vitest setup,
// so it runs before any shared service. Storage and env are read lazily on every call so tests
// can replace localStorage and use vi.stubEnv.
configurePlatform({
    storage: browserStorage,
    apiBaseUrl: () => import.meta.env.VITE_API_BASE_URL,
    isDev: () => Boolean(import.meta.env.DEV),
    onSessionExpired: () => {
        if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED));
    },
    onSessionInvalidated: () => {
        if (typeof window !== 'undefined' && window.location.pathname !== '/') window.location.href = '/';
    },
    // Serialize refresh-token rotation across tabs. Older browsers fall back to a per-tab promise.
    withExclusiveLock: (name, run) => (typeof navigator !== 'undefined' && navigator.locks
        ? navigator.locks.request(name, run)
        : Promise.resolve().then(run)),
});
