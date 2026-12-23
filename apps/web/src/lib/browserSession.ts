import type { PlatformStorage } from '@boardbuddy/shared/platform';
import { SESSION_KEYS } from '@boardbuddy/shared/lib/session';

const TAB_ONLY = 'boardbuddy.tab-session';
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
        } else {
            sessionStorage.setItem(TAB_ONLY, '1');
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
