import type { PlatformStorage } from '@boardbuddy/shared/platform';
import { SESSION_KEYS } from '@boardbuddy/shared/lib/session';

// Marks a sign-in kept in this tab only. The value names the sign-in; see leaveCopiedTabSession.
const TAB_ONLY = 'boardbuddy.tab-session';
const COPY_CHECK_MS = 1_500;
const accountKeys = new Set<string>([
    SESSION_KEYS.accessToken, SESSION_KEYS.refreshToken, SESSION_KEYS.tempAccessToken,
    SESSION_KEYS.accountId, SESSION_KEYS.autoLogin, SESSION_KEYS.signInNotice,
    'phone_sharing_consent_account_id', 'phone_sharing_consent_preference',
]);

const credentials = () => sessionStorage.getItem(TAB_ONLY) ? sessionStorage : localStorage;

// A refresh rotates credentials without changing the account or its authentication stage.
function owner() {
    const storage = credentials();
    const stage = storage.getItem(SESSION_KEYS.accessToken) ? 'member'
        : storage.getItem(SESSION_KEYS.tempAccessToken) ? 'signup' : 'none';
    return `${stage}:${storage.getItem(SESSION_KEYS.accountId) ?? ''}`;
}

let releaseTab = () => {};

/**
 * Holds the lock of a tab-only sign-in while this document lives. Resolves false when another open tab
 * holds it. A reload may ask just before the previous document lets go, so the answer waits briefly.
 */
function holdTabSession(id: string): Promise<boolean> {
    releaseTab();
    if (!navigator.locks) return Promise.resolve(true);
    const released = new Promise<void>(resolve => { releaseTab = resolve; });
    const giveUp = new AbortController();
    const timer = window.setTimeout(() => giveUp.abort(), COPY_CHECK_MS);
    return new Promise(resolve => {
        navigator.locks.request(`${TAB_ONLY}:${id}`, { signal: giveUp.signal }, () => {
            window.clearTimeout(timer);
            resolve(true);
            return released;
        }).catch(() => {
            window.clearTimeout(timer);
            // Only a lock that stayed taken proves a copy; a browser that refuses locks does not.
            resolve(!giveUp.signal.aborted);
        });
    });
}

function startTabSession(): string {
    const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), part => part.toString(36)).join('-');
    sessionStorage.setItem(TAB_ONLY, id);
    return id;
}

/**
 * Duplicating a tab copies its sessionStorage, tab-only sign-in included. Two tabs would then spend the
 * same refresh token, which the server treats as theft and answers by signing out both. The copy
 * forgets the sign-in instead and starts like any other new tab; the original stays signed in.
 * Run before {@link initializeBrowserSession}.
 */
export async function leaveCopiedTabSession(): Promise<void> {
    const id = sessionStorage.getItem(TAB_ONLY);
    if (!id) return;
    // Earlier versions marked every tab alike, so that value says nothing about copies.
    if (await holdTabSession(id === '1' ? startTabSession() : id)) return;
    for (const key of accountKeys) sessionStorage.removeItem(key);
    sessionStorage.removeItem(TAB_ONLY);
}

/** A page kept for the back button lets go of its lock, and checks again if it is shown once more. */
export function watchTabSession() {
    window.addEventListener('pagehide', () => releaseTab());
    window.addEventListener('pageshow', event => {
        if (!event.persisted || !sessionStorage.getItem(TAB_ONLY)) return;
        void leaveCopiedTabSession().then(() => {
            if (!sessionStorage.getItem(TAB_ONLY)) window.location.reload();
        });
    });
}

let initialOwner: string | undefined;

/** Run before routing. Discard credentials older clients persisted without permission to remember. */
export function initializeBrowserSession() {
    if (localStorage.getItem(SESSION_KEYS.autoLogin) !== 'true') {
        for (const key of accountKeys) {
            if (key !== SESSION_KEYS.signInNotice) localStorage.removeItem(key);
        }
    }
    initialOwner = owner();
}

export function accountChangedElsewhere() {
    return initialOwner !== undefined && initialOwner !== owner();
}

// Do not use a different account's tokens even in the interval before the browser's storage
// event. Stale callbacks must not remove or overwrite its credentials either.
function storageFor(key: string) {
    if (!accountKeys.has(key)) return localStorage;
    return accountChangedElsewhere() ? null : credentials();
}

function recordOwnChange(key: string) {
    if (initialOwner !== undefined && accountKeys.has(key)) initialOwner = owner();
}

export const browserStorage: PlatformStorage = {
    beginSession(remember) {
        if (accountChangedElsewhere()) throw new Error('Account changed in another tab');
        // Choose the destination before writing any credentials, including temporary signup tokens.
        // Replace the active sign-in even when the new login opts out of persistence.
        // An already private tab must leave another tab's remembered account alone.
        if (remember || credentials() === localStorage) {
            for (const key of accountKeys) localStorage.removeItem(key);
        }
        for (const key of accountKeys) sessionStorage.removeItem(key);
        if (remember) {
            localStorage.setItem(SESSION_KEYS.autoLogin, 'true');
            sessionStorage.removeItem(TAB_ONLY);
            releaseTab();
        } else {
            void holdTabSession(startTabSession());
        }
        recordOwnChange(SESSION_KEYS.accountId);
    },
    getItem: key => storageFor(key)?.getItem(key) ?? null,
    setItem(key, value) {
        const storage = storageFor(key);
        if (!storage) return;
        storage.setItem(key, value);
        recordOwnChange(key);
    },
    removeItem(key) {
        const storage = storageFor(key);
        if (!storage) return;
        storage.removeItem(key);
        recordOwnChange(key);
    },
};
