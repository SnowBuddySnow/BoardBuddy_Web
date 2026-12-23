import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { configurePlatform } from '@boardbuddy/shared/platform';
import { hydrateStorage } from '@boardbuddy/shared/lib/hydratedStorage';
import { SESSION_KEYS } from '@boardbuddy/shared/lib/session';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBaseUrl?: string; appEnv?: string; webUrl?: string };

// Credentials stay on this device (no iCloud Keychain sync) and are readable after the first
// unlock, so background tasks such as notification handling can use them.
const secureStoreOptions: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

let initialization: Promise<void> | null = null;

/**
 * Loads persisted credentials from the secure store into memory, then binds @boardbuddy/shared.
 * Await this before rendering anything that calls a shared service.
 */
export function initializePlatform(): Promise<void> {
    initialization ??= (async () => {
        const storage = await hydrateStorage({
            getItemAsync: key => SecureStore.getItemAsync(key, secureStoreOptions),
            setItemAsync: (key, value) => SecureStore.setItemAsync(key, value, secureStoreOptions),
            deleteItemAsync: key => SecureStore.deleteItemAsync(key, secureStoreOptions),
        }, error => console.warn('Secure storage failed', error instanceof Error ? error.name : 'unknown'), {
            // The token pair is written as one keychain record so it can never be restored half-rotated.
            bundles: { session: [SESSION_KEYS.accessToken, SESSION_KEYS.refreshToken] },
        });

        // Signup proofs are scoped to this running app. Never restore an abandoned signup on restart.
        storage.removeItem(SESSION_KEYS.tempAccessToken);
        let pending: string | null = null;
        configurePlatform({
            storage: {
                getItem: key => key === SESSION_KEYS.tempAccessToken ? pending : storage.getItem(key),
                setItem: (key, value) => {
                    if (key === SESSION_KEYS.tempAccessToken) pending = value;
                    else storage.setItem(key, value);
                },
                removeItem: key => {
                    if (key === SESSION_KEYS.tempAccessToken) pending = null;
                    else storage.removeItem(key);
                },
                flush: () => storage.flush(),
            },
            apiBaseUrl: () => extra.apiBaseUrl,
            isDev: () => __DEV__,
            onSessionExpired: () => router.replace('/sign-in'),
            onSessionInvalidated: () => router.replace('/sign-in'),
            // Marks sessions as native so the server issues the 30-day rolling app session.
            requestHeaders: () => ({ 'X-BoardBuddy-Client': 'native' }),
            // A single JavaScript context: the shared client's in-process single flight is enough.
        });
    })();
    return initialization;
}

export const appEnv = extra.appEnv ?? 'development';
export const webUrl = extra.webUrl ?? 'https://www.boardbuddy.kr';

export const eventsEnabled = Constants.expoConfig?.extra?.eventsEnabled === true;
