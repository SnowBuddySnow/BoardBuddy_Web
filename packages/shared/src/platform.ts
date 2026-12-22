/**
 * Platform services injected by each app. Shared code never touches `window`, `localStorage`,
 * `import.meta.env` or React Native APIs directly; it goes through {@link platform}.
 *
 * Web wires these to the browser (apps/web/src/platform.ts). Mobile will back `storage` with an
 * in-memory cache hydrated from expo-secure-store before the first render, so reads stay synchronous.
 */
export interface PlatformStorage {
    /** Select the credential store before the first write of a new social sign-in. */
    beginSession?(remember: boolean): void;
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
    /**
     * Resolves once earlier writes are durable. Browser storage is synchronous and omits it; mobile
     * secure storage persists in the background, so sign-out awaits it before reporting success.
     */
    flush?(): Promise<void>;
}

export interface Platform {
    /** Persistent synchronous key-value storage for session credentials and small preferences. */
    storage: PlatformStorage;
    /** Configured API base URL (for example `https://api.boardbuddy.kr/api`). Read on every request. */
    apiBaseUrl(): string | undefined;
    /** Development build: enables dev-only overrides. */
    isDev(): boolean;
    /** Called after an expired session's credentials were cleared, so the UI can show sign-in. */
    onSessionExpired(): void;
    /** Called when the refresh credential was rejected. Web returns to the start page. */
    onSessionInvalidated(): void;
    /**
     * Runs a token refresh exclusively across every context sharing {@link storage}
     * (web: all tabs, via Web Locks). Omit when the platform has a single context.
     */
    withExclusiveLock?<T>(name: string, run: () => T | Promise<T>): Promise<T>;
    /**
     * Extra headers for every API request, session and public clients alike. Native apps send
     * `X-BoardBuddy-Client: native` so the server issues app-length sessions. Never overrides a
     * header the request already sets.
     */
    requestHeaders?(): Record<string, string>;
}

// Kept on globalThis so the binding survives module re-evaluation (vi.resetModules, HMR).
const KEY = Symbol.for('@boardbuddy/shared/platform');
type Holder = { [KEY]?: Platform };

/** Call once at startup, before any shared service runs. Later calls replace the platform (tests). */
export function configurePlatform(next: Platform): void {
    (globalThis as Holder)[KEY] = next;
}

export function platform(): Platform {
    const configured = (globalThis as Holder)[KEY];
    if (!configured) {
        throw new Error('@boardbuddy/shared: configurePlatform() must be called before using shared services');
    }
    return configured;
}

/** Applies {@link Platform.requestHeaders} without replacing headers a request set explicitly. */
export const applyPlatformHeaders = (headers: { has(name: string): boolean; set(name: string, value: string): unknown }): void => {
    const extra = platform().requestHeaders?.() ?? {};
    for (const [name, value] of Object.entries(extra)) {
        if (!headers.has(name)) headers.set(name, value);
    }
};

/** Base URL for clients that bypass the session client. Falls back to the same-origin `/api` proxy. */
export const publicApiBaseUrl = (): string => (platform().apiBaseUrl() || '/api').replace(/\/$/, '');
