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
        await storage.flush();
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
