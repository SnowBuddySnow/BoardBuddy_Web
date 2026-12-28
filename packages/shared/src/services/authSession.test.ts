import { afterEach, describe, expect, it, vi } from 'vitest';
import { configurePlatform } from '../platform';
import { hydrateStorage, type AsyncKeyValueBackend } from '../lib/hydratedStorage';
import { saveAuthTokens } from '../lib/session';
import { forgetSession, signOutSession } from './authSession';

/** A keychain whose writes land a little later, like expo-secure-store. */
class SlowBackend implements AsyncKeyValueBackend {
    readonly data = new Map<string, string>();
    async getItemAsync(key: string) { return this.data.get(key) ?? null; }
    async setItemAsync(key: string, value: string) { await new Promise(r => setTimeout(r, 5)); this.data.set(key, value); }
    async deleteItemAsync(key: string) { await new Promise(r => setTimeout(r, 5)); this.data.delete(key); }
}

describe('signOutSession', () => {
    afterEach(() => vi.restoreAllMocks());

    it('does not finish until the cleared credentials are gone from the keychain', async () => {
        const backend = new SlowBackend();
        const bundles = { session: ['accessToken', 'refreshToken'] };
        const storage = await hydrateStorage(backend, undefined, { bundles });
        configurePlatform({
            storage,
            apiBaseUrl: () => 'http://127.0.0.1:9/api',
            isDev: () => false,
            onSessionExpired: () => {},
            onSessionInvalidated: () => {},
        });
        saveAuthTokens('synthetic-access', 'synthetic-refresh');
        await storage.flush();
        // Revoking on the server fails offline; sign-out must still be complete locally.
        const axios = (await import('axios')).default;
        vi.spyOn(axios.Axios.prototype, 'request').mockRejectedValue(new Error('offline'));

        await expect(signOutSession()).resolves.toBe(true);

        // A restart immediately after sign-out reads the keychain afresh.
        const restarted = await hydrateStorage(backend, undefined, { bundles });
        expect(restarted.getItem('accessToken')).toBeNull();
        expect(restarted.getItem('refreshToken')).toBeNull();
    });

    it('still signs out and asks the server to revoke when the keychain cannot delete, and says so', async () => {
        const backend = new SlowBackend();
        const bundles = { session: ['accessToken', 'refreshToken'] };
        const storage = await hydrateStorage({
            getItemAsync: key => backend.getItemAsync(key),
            setItemAsync: (key, value) => backend.setItemAsync(key, value),
            deleteItemAsync: async () => { throw new Error('keychain locked'); },
        }, undefined, { bundles });
        configurePlatform({
            storage,
            apiBaseUrl: () => 'http://127.0.0.1:9/api',
            isDev: () => false,
            onSessionExpired: () => {},
            onSessionInvalidated: () => {},
        });
        saveAuthTokens('synthetic-access', 'synthetic-refresh');
        await storage.flush();
        const axios = (await import('axios')).default;
        const request = vi.spyOn(axios.Axios.prototype, 'request').mockResolvedValue({ data: {} });

        await expect(signOutSession()).resolves.toBe(false);
        expect(storage.getItem('accessToken')).toBeNull();
        expect(request).toHaveBeenCalledWith(expect.objectContaining({ url: '/auth/logout' }));
        // A deleted account's session is already over on the server.
        request.mockClear();
        saveAuthTokens('synthetic-access', 'synthetic-refresh');
        await expect(forgetSession()).resolves.toBe(false);
        expect(storage.getItem('refreshToken')).toBeNull();
        expect(request).not.toHaveBeenCalled();
    });
});
