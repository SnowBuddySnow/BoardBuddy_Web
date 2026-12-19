import { describe, expect, it } from 'vitest';
import { hydrateStorage, type AsyncKeyValueBackend } from './hydratedStorage';

class MemoryBackend implements AsyncKeyValueBackend {
    readonly data = new Map<string, string>();
    readonly log: string[] = [];
    async getItemAsync(key: string) { return this.data.get(key) ?? null; }
    async setItemAsync(key: string, value: string) {
        await new Promise(resolve => setTimeout(resolve, value.length % 3));
        this.log.push(`set ${key}`);
        this.data.set(key, value);
    }
    async deleteItemAsync(key: string) { this.log.push(`delete ${key}`); this.data.delete(key); }
}

describe('hydrated secure storage', () => {
    it('reads synchronously, persists in order and restores after a restart', async () => {
        const backend = new MemoryBackend();
        const first = await hydrateStorage(backend);
        first.setItem('accessToken', 'token-a');
        first.setItem('refreshToken', 'refresh-a');
        first.setItem('dev crew/override', 'x');
        first.removeItem('dev crew/override');
        first.setItem('accessToken', 'token-b');
        expect(first.getItem('accessToken')).toBe('token-b');
        await first.flush();

        expect(backend.log.filter(line => line.includes('override'))).toEqual(['set bb.dev_crew_override', 'delete bb.dev_crew_override']);
        const restarted = await hydrateStorage(backend);
        expect(restarted.getItem('accessToken')).toBe('token-b');
        expect(restarted.getItem('refreshToken')).toBe('refresh-a');
        expect(restarted.getItem('dev crew/override')).toBeNull();
    });

    it('starts empty when the backend fails and reports the error', async () => {
        const errors: unknown[] = [];
        const storage = await hydrateStorage({
            getItemAsync: async () => { throw new Error('keychain locked'); },
            setItemAsync: async () => { throw new Error('keychain locked'); },
            deleteItemAsync: async () => {},
        }, error => errors.push(error));
        expect(storage.getItem('accessToken')).toBeNull();
        storage.setItem('accessToken', 'token');
        expect(storage.getItem('accessToken')).toBe('token');
        // A write that failed after its retry is reported to the next flush, once.
        await expect(storage.flush()).rejects.toThrow('keychain locked');
        await expect(storage.flush()).resolves.toBeUndefined();
        expect(errors.length).toBeGreaterThanOrEqual(2);
    });

    it('stores bundled keys as one record so a token pair is never half-written', async () => {
        const backend = new MemoryBackend();
        const bundles = { session: ['accessToken', 'refreshToken'] };
        const first = await hydrateStorage(backend, undefined, { bundles });
        first.setItem('accessToken', 'token-a');
        first.setItem('refreshToken', 'refresh-a');
        first.setItem('autoLogin', 'true');
        await first.flush();
        expect(JSON.parse(backend.data.get('bb.bundle.session') ?? '{}')).toEqual({ accessToken: 'token-a', refreshToken: 'refresh-a' });
        expect(backend.data.has('bb.accessToken')).toBe(false);
        expect(JSON.parse(backend.data.get('boardbuddy.storage-index') ?? '[]')).toEqual(['autoLogin']);

        const restarted = await hydrateStorage(backend, undefined, { bundles });
        expect(restarted.getItem('accessToken')).toBe('token-a');
        expect(restarted.getItem('refreshToken')).toBe('refresh-a');
        restarted.removeItem('accessToken');
        restarted.removeItem('refreshToken');
        await restarted.flush();
        expect(backend.data.has('bb.bundle.session')).toBe(false);
    });

    it('never writes a new access token next to the refresh token it replaced', async () => {
        const backend = new MemoryBackend();
        const written: string[] = [];
        const recording: AsyncKeyValueBackend = {
            getItemAsync: key => backend.getItemAsync(key),
            setItemAsync: async (key, value) => { if (key === 'bb.bundle.session') written.push(value); await backend.setItemAsync(key, value); },
            deleteItemAsync: key => backend.deleteItemAsync(key),
        };
        const bundles = { session: ['accessToken', 'refreshToken'] };
        const storage = await hydrateStorage(recording, undefined, { bundles });
        storage.setItem('accessToken', 'access-1');
        storage.setItem('refreshToken', 'refresh-1');
        await storage.flush();

        // A rotation saves both tokens in one call: one write with both, never { access-2, refresh-1 }.
        storage.setItem('accessToken', 'access-2');
        storage.setItem('refreshToken', 'refresh-2');
        // A change while that write is queued joins it; a change after it starts gets its own write.
        storage.setItem('accessToken', 'access-3');
        storage.setItem('refreshToken', 'refresh-3');
        await storage.flush();
        expect(written.map(value => JSON.parse(value))).toEqual([
            { accessToken: 'access-1', refreshToken: 'refresh-1' },
            { accessToken: 'access-3', refreshToken: 'refresh-3' },
        ]);
    });

    it('keeps a change made while a bundle write is retrying', async () => {
        const backend = new MemoryBackend();
        let failNext = true;
        const flaky: AsyncKeyValueBackend = {
            getItemAsync: key => backend.getItemAsync(key),
            setItemAsync: async (key, value) => {
                if (failNext) { failNext = false; storage.setItem('refreshToken', 'refresh-late'); throw new Error('keychain busy'); }
                await backend.setItemAsync(key, value);
            },
            deleteItemAsync: key => backend.deleteItemAsync(key),
        };
        const storage = await hydrateStorage(flaky, undefined, { bundles: { session: ['accessToken', 'refreshToken'] } });
        storage.setItem('accessToken', 'access-1');
        storage.setItem('refreshToken', 'refresh-1');
        await storage.flush();
        await storage.flush();
        expect(JSON.parse(backend.data.get('bb.bundle.session') ?? '{}')).toEqual({ accessToken: 'access-1', refreshToken: 'refresh-late' });
    });

    it('retries a failed write once before reporting it', async () => {
        const backend = new MemoryBackend();
        let failures = 1;
        const errors: unknown[] = [];
        const storage = await hydrateStorage({
            getItemAsync: key => backend.getItemAsync(key),
            setItemAsync: async (key, value) => {
                if (failures-- > 0) throw new Error('transient');
                await backend.setItemAsync(key, value);
            },
            deleteItemAsync: key => backend.deleteItemAsync(key),
        }, error => errors.push(error));
        storage.setItem('accountId', '7');
        await storage.flush();
        expect(backend.data.get('bb.accountId')).toBe('7');
        expect(errors).toEqual([]);
    });
});
